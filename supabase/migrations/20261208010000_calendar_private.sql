BEGIN;

CREATE SCHEMA calendar_private;
REVOKE ALL ON SCHEMA calendar_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA calendar_private TO service_role;

CREATE TABLE calendar_private.workspaces (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  revision bigint NOT NULL DEFAULT 0
);

CREATE TABLE calendar_private.policy_versions (
  owner_id uuid NOT NULL REFERENCES calendar_private.workspaces ON DELETE CASCADE,
  effective_from date NOT NULL,
  weekend smallint[] NOT NULL CHECK (
    weekend <@ ARRAY[1,2,3,4,5,6,7]::smallint[] AND array_position(weekend, NULL) IS NULL
  ),
  wfh_quota smallint NOT NULL CHECK (wfh_quota BETWEEN 0 AND 31),
  PRIMARY KEY (owner_id, effective_from)
);

CREATE TABLE calendar_private.events (
  owner_id uuid NOT NULL REFERENCES calendar_private.workspaces ON DELETE CASCADE,
  id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('holiday', 'office', 'personal')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 4000),
  status text NOT NULL CHECK (status IN ('confirmed', 'tentative', 'undetermined', 'cancelled')),
  start_date date,
  end_date date,
  starts_at timestamptz,
  ends_at timestamptz,
  PRIMARY KEY (owner_id, id),
  CHECK (status NOT IN ('tentative', 'undetermined') OR kind = 'holiday'),
  CHECK (
    (start_date IS NULL AND end_date IS NULL AND starts_at IS NULL AND ends_at IS NULL
      AND kind = 'holiday' AND status IN ('undetermined', 'cancelled'))
    OR (start_date IS NOT NULL AND end_date IS NOT NULL AND start_date < end_date
      AND end_date - start_date <= 366 AND starts_at IS NULL AND ends_at IS NULL AND status <> 'undetermined')
    OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND starts_at < ends_at
      AND ends_at - starts_at <= interval '366 days' AND start_date IS NULL AND end_date IS NULL AND kind <> 'holiday')
  )
);

CREATE INDEX calendar_events_dates ON calendar_private.events (owner_id, start_date, end_date);
CREATE INDEX calendar_events_instants ON calendar_private.events (owner_id, starts_at, ends_at);

CREATE TABLE calendar_private.command_receipts (
  owner_id uuid NOT NULL REFERENCES calendar_private.workspaces ON DELETE CASCADE,
  request_id uuid NOT NULL,
  command jsonb NOT NULL,
  revision bigint NOT NULL,
  PRIMARY KEY (owner_id, request_id)
);

ALTER TABLE calendar_private.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_private.policy_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_private.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_private.command_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA calendar_private FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA calendar_private TO service_role;

CREATE FUNCTION calendar_private.project_days(p_owner uuid, p_start date, p_end date)
RETURNS TABLE (day date, weekend boolean, holidays jsonb)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT d.day, extract(isodow FROM d.day)::smallint = ANY(coalesce(policy.weekend, ARRAY[6,7]::smallint[])),
    coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title) ORDER BY e.title, e.id)
      FROM calendar_private.events e
      WHERE e.owner_id = p_owner AND e.kind = 'holiday' AND e.status = 'confirmed'
        AND d.day >= e.start_date AND d.day < e.end_date
    ), '[]'::jsonb)
  FROM (SELECT p_start + i AS day FROM generate_series(0, p_end - p_start - 1) AS i) d
  LEFT JOIN LATERAL (
    SELECT v.weekend FROM calendar_private.policy_versions v
    WHERE v.owner_id = p_owner AND v.effective_from <= d.day
    ORDER BY v.effective_from DESC LIMIT 1
  ) policy ON true;
$$;

CREATE FUNCTION public.calendar_range(p_owner uuid, p_start date, p_end date)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = ''
AS $$
DECLARE
  today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF p_start IS NULL OR p_end IS NULL OR p_end - p_start NOT BETWEEN 1 AND 366 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid calendar range';
  END IF;
  RETURN jsonb_build_object(
    'today', today,
    'revision', coalesce((SELECT revision FROM calendar_private.workspaces WHERE owner_id = p_owner), 0),
    'days', (SELECT jsonb_agg(to_jsonb(d) ORDER BY d.day) FROM calendar_private.project_days(p_owner, p_start, p_end) d),
    'events', coalesce((
      SELECT jsonb_agg(to_jsonb(e) - 'owner_id' ORDER BY e.start_date, e.starts_at, e.id)
      FROM calendar_private.events e WHERE e.owner_id = p_owner AND e.status <> 'cancelled'
        AND (e.status = 'undetermined'
          OR (e.start_date < p_end AND e.end_date > p_start)
          OR (e.starts_at < (p_end::timestamp AT TIME ZONE 'Asia/Dhaka')
            AND e.ends_at > (p_start::timestamp AT TIME ZONE 'Asia/Dhaka')))
    ), '[]'::jsonb),
    'nextHoliday', (
      SELECT jsonb_build_object('title', e.title, 'date', greatest(e.start_date, today),
        'days', greatest(e.start_date, today) - today)
      FROM calendar_private.events e WHERE e.owner_id = p_owner AND e.kind = 'holiday'
        AND e.status = 'confirmed' AND e.end_date > today
      ORDER BY greatest(e.start_date, today), e.title, e.id LIMIT 1
    )
  );
END;
$$;

CREATE FUNCTION public.calendar_write_event(
  p_owner uuid, p_request uuid, p_revision bigint, p_event jsonb
) RETURNS bigint LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  current_revision bigint;
  receipt calendar_private.command_receipts%ROWTYPE;
  event_row calendar_private.events%ROWTYPE;
BEGIN
  IF p_request IS NULL OR p_revision IS NULL OR jsonb_typeof(p_event) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid calendar command';
  END IF;
  INSERT INTO calendar_private.workspaces (owner_id) VALUES (p_owner) ON CONFLICT DO NOTHING;
  SELECT revision INTO STRICT current_revision FROM calendar_private.workspaces WHERE owner_id = p_owner FOR UPDATE;
  SELECT * INTO receipt FROM calendar_private.command_receipts WHERE owner_id = p_owner AND request_id = p_request;
  IF FOUND THEN
    IF receipt.command <> p_event THEN
      RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar request already used';
    END IF;
    RETURN receipt.revision;
  END IF;
  IF p_revision <> current_revision THEN
    RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar changed';
  END IF;
  event_row := jsonb_populate_record(NULL::calendar_private.events, p_event);
  INSERT INTO calendar_private.events (owner_id, id, kind, title, notes, status, start_date, end_date, starts_at, ends_at)
  VALUES (p_owner, event_row.id, event_row.kind, event_row.title, coalesce(event_row.notes, ''), event_row.status,
    event_row.start_date, event_row.end_date, event_row.starts_at, event_row.ends_at)
  ON CONFLICT (owner_id, id) DO UPDATE SET kind = excluded.kind, title = excluded.title, notes = excluded.notes,
    status = excluded.status, start_date = excluded.start_date, end_date = excluded.end_date,
    starts_at = excluded.starts_at, ends_at = excluded.ends_at;
  UPDATE calendar_private.workspaces SET revision = revision + 1 WHERE owner_id = p_owner RETURNING revision INTO current_revision;
  INSERT INTO calendar_private.command_receipts VALUES (p_owner, p_request, p_event, current_revision);
  RETURN current_revision;
END;
$$;

REVOKE ALL ON FUNCTION calendar_private.project_days(uuid,date,date),
  public.calendar_range(uuid,date,date), public.calendar_write_event(uuid,uuid,bigint,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION calendar_private.project_days(uuid,date,date),
  public.calendar_range(uuid,date,date), public.calendar_write_event(uuid,uuid,bigint,jsonb) TO service_role;

COMMIT;
