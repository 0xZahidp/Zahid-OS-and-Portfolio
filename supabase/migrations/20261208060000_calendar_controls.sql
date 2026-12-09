BEGIN;

CREATE TABLE calendar_private.reminders (
  owner_id uuid NOT NULL REFERENCES calendar_private.workspaces ON DELETE CASCADE,
  id uuid NOT NULL,
  event_id uuid,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  due_at timestamptz NOT NULL,
  state text NOT NULL CHECK (state IN ('open', 'completed', 'dismissed')),
  PRIMARY KEY (owner_id, id),
  FOREIGN KEY (owner_id, event_id) REFERENCES calendar_private.events (owner_id, id)
);
CREATE INDEX calendar_reminders_due ON calendar_private.reminders (owner_id, due_at) WHERE state = 'open';
ALTER TABLE calendar_private.reminders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON calendar_private.reminders FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON calendar_private.reminders TO service_role;

CREATE FUNCTION public.calendar_controls(p_owner uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT jsonb_build_object('reminders', coalesce((
    SELECT jsonb_agg(to_jsonb(r) - 'owner_id' ORDER BY (r.state <> 'open'), r.due_at)
    FROM (SELECT * FROM calendar_private.reminders WHERE owner_id = p_owner
      ORDER BY (state <> 'open'), due_at LIMIT 150) r
  ), '[]'::jsonb), 'policies', coalesce((
    SELECT jsonb_agg(to_jsonb(v) - 'owner_id' ORDER BY v.effective_from DESC)
    FROM (SELECT * FROM calendar_private.policy_versions WHERE owner_id = p_owner
      ORDER BY effective_from DESC LIMIT 30) v
  ), '[]'::jsonb));
$$;

CREATE FUNCTION public.calendar_write_control(p_owner uuid, p_request uuid, p_revision bigint,
  p_operation text, p_body jsonb)
RETURNS bigint LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  current_revision bigint;
  receipt calendar_private.command_receipts%ROWTYPE;
  command jsonb := jsonb_build_object('type', p_operation, 'body', p_body);
  policy calendar_private.policy_versions%ROWTYPE;
  reminder calendar_private.reminders%ROWTYPE;
BEGIN
  IF p_request IS NULL OR p_revision IS NULL OR jsonb_typeof(p_body) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid calendar control request';
  END IF;
  INSERT INTO calendar_private.workspaces (owner_id) VALUES (p_owner) ON CONFLICT DO NOTHING;
  SELECT revision INTO STRICT current_revision FROM calendar_private.workspaces WHERE owner_id = p_owner FOR UPDATE;
  SELECT * INTO receipt FROM calendar_private.command_receipts WHERE owner_id = p_owner AND request_id = p_request;
  IF FOUND THEN
    IF receipt.command <> command THEN RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar request already used'; END IF;
    RETURN receipt.revision;
  END IF;
  IF p_revision <> current_revision THEN RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar changed'; END IF;
  IF p_operation = 'policy' THEN
    policy := jsonb_populate_record(NULL::calendar_private.policy_versions, p_body);
    IF extract(day FROM policy.effective_from) IS DISTINCT FROM 1::numeric
      OR policy.effective_from < date_trunc('month', now() AT TIME ZONE 'Asia/Dhaka')::date
      OR cardinality(policy.weekend) <> (SELECT count(DISTINCT day) FROM unnest(policy.weekend) day)
    THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Use an effective month and distinct weekend days'; END IF;
    INSERT INTO calendar_private.policy_versions VALUES (p_owner, policy.effective_from, policy.weekend, policy.wfh_quota);
    IF EXISTS (
      SELECT FROM calendar_private.workday_bookings b
      CROSS JOIN LATERAL calendar_private.project_days(p_owner, b.day, b.day + 1) d
      WHERE b.owner_id = p_owner AND b.day >= policy.effective_from AND
        (d.weekend OR (public.calendar_wfh_month(p_owner, b.day) ->> 'remaining')::int < 0)
    ) THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Resolve WFH bookings before changing this policy'; END IF;
    PERFORM calendar_private.validate_leave(p_owner);
  ELSIF p_operation = 'reminder' THEN
    reminder := jsonb_populate_record(NULL::calendar_private.reminders, p_body);
    INSERT INTO calendar_private.reminders (owner_id, id, event_id, title, due_at, state)
    VALUES (p_owner, reminder.id, reminder.event_id, reminder.title, reminder.due_at, reminder.state)
    ON CONFLICT (owner_id, id) DO UPDATE SET event_id = excluded.event_id, title = excluded.title,
      due_at = excluded.due_at, state = excluded.state;
  ELSE
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Unknown calendar control';
  END IF;
  UPDATE calendar_private.workspaces SET revision = revision + 1 WHERE owner_id = p_owner RETURNING revision INTO current_revision;
  INSERT INTO calendar_private.command_receipts VALUES (p_owner, p_request, command, current_revision);
  RETURN current_revision;
END;
$$;

REVOKE ALL ON FUNCTION public.calendar_controls(uuid),
  public.calendar_write_control(uuid,uuid,bigint,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_controls(uuid),
  public.calendar_write_control(uuid,uuid,bigint,text,jsonb) TO service_role;
COMMIT;
