BEGIN;

CREATE TABLE calendar_private.workday_bookings (
  owner_id uuid NOT NULL REFERENCES calendar_private.workspaces ON DELETE CASCADE,
  day date NOT NULL,
  booked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, day)
);
ALTER TABLE calendar_private.workday_bookings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON calendar_private.workday_bookings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON calendar_private.workday_bookings TO service_role;

CREATE TABLE calendar_private.booking_history (
  owner_id uuid NOT NULL REFERENCES calendar_private.workspaces ON DELETE CASCADE,
  request_id uuid NOT NULL,
  previous_day date,
  booked_day date,
  changed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, request_id)
);
ALTER TABLE calendar_private.booking_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON calendar_private.booking_history FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON calendar_private.booking_history TO service_role;

CREATE FUNCTION public.calendar_wfh_month(p_owner uuid, p_month date)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH month AS (
    SELECT date_trunc('month', p_month::timestamp)::date AS starts,
      (date_trunc('month', p_month::timestamp) + interval '1 month')::date AS ends,
      (now() AT TIME ZONE 'Asia/Dhaka')::date AS today
  ), limits AS (
    SELECT coalesce((SELECT wfh_quota FROM calendar_private.policy_versions
      WHERE owner_id = p_owner AND effective_from <= month.starts
      ORDER BY effective_from DESC LIMIT 1), 2) AS quota FROM month
  ), bookings AS (
    SELECT b.day, month.today FROM month JOIN calendar_private.workday_bookings b
      ON b.owner_id = p_owner AND b.day >= month.starts AND b.day < month.ends
  )
  SELECT jsonb_build_object('quota', (SELECT quota FROM limits),
    'used', count(*) FILTER (WHERE day <= today), 'reserved', count(*) FILTER (WHERE day > today),
    'remaining', (SELECT quota FROM limits) - count(*),
    'dates', coalesce(jsonb_agg(day ORDER BY day), '[]'::jsonb))
  FROM bookings;
$$;

CREATE FUNCTION public.calendar_write_wfh(p_owner uuid, p_request uuid, p_revision bigint,
  p_previous date, p_day date)
RETURNS bigint LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  current_revision bigint;
  receipt calendar_private.command_receipts%ROWTYPE;
  command jsonb := jsonb_build_object('type', 'wfh', 'previous', p_previous, 'day', p_day);
BEGIN
  IF p_request IS NULL OR p_revision IS NULL OR (p_previous IS NULL AND p_day IS NULL) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid booking request';
  END IF;
  INSERT INTO calendar_private.workspaces (owner_id) VALUES (p_owner) ON CONFLICT DO NOTHING;
  SELECT revision INTO STRICT current_revision FROM calendar_private.workspaces WHERE owner_id = p_owner FOR UPDATE;
  SELECT * INTO receipt FROM calendar_private.command_receipts WHERE owner_id = p_owner AND request_id = p_request;
  IF FOUND THEN
    IF receipt.command <> command THEN RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar request already used'; END IF;
    RETURN receipt.revision;
  END IF;
  IF p_revision <> current_revision THEN
    RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar changed';
  END IF;
  IF p_previous IS NOT NULL THEN
    DELETE FROM calendar_private.workday_bookings WHERE owner_id = p_owner AND day = p_previous;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'The WFH booking no longer exists'; END IF;
  END IF;
  IF p_day IS NOT NULL THEN
    IF EXISTS (SELECT FROM calendar_private.project_days(p_owner, p_day, p_day + 1)
      WHERE weekend OR jsonb_array_length(holidays) > 0) THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WFH requires a scheduled working day';
    END IF;
    IF EXISTS (SELECT FROM calendar_private.workday_bookings WHERE owner_id = p_owner AND day BETWEEN p_day - 1 AND p_day + 1) THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'WFH dates must be unique and nonconsecutive';
    END IF;
    IF (public.calendar_wfh_month(p_owner, p_day) ->> 'remaining')::integer <= 0 THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'The monthly WFH allowance is exhausted';
    END IF;
    INSERT INTO calendar_private.workday_bookings (owner_id, day) VALUES (p_owner, p_day);
  END IF;
  UPDATE calendar_private.workspaces SET revision = revision + 1 WHERE owner_id = p_owner RETURNING revision INTO current_revision;
  INSERT INTO calendar_private.command_receipts VALUES (p_owner, p_request, command, current_revision);
  INSERT INTO calendar_private.booking_history (owner_id, request_id, previous_day, booked_day)
    VALUES (p_owner, p_request, p_previous, p_day);
  RETURN current_revision;
END;
$$;

CREATE FUNCTION calendar_private.reject_holiday_wfh_conflict()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF NEW.kind = 'holiday' AND NEW.status = 'confirmed' AND EXISTS (
    SELECT FROM calendar_private.workday_bookings b
    WHERE b.owner_id = NEW.owner_id AND b.day >= NEW.start_date AND b.day < NEW.end_date
  ) THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Resolve WFH bookings before confirming this holiday'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER calendar_holiday_wfh_conflict BEFORE INSERT OR UPDATE ON calendar_private.events
  FOR EACH ROW EXECUTE FUNCTION calendar_private.reject_holiday_wfh_conflict();

CREATE FUNCTION public.calendar_workspace(p_owner uuid, p_start date, p_end date, p_month date)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT public.calendar_range(p_owner, p_start, p_end) ||
    jsonb_build_object('wfh', public.calendar_wfh_month(p_owner, p_month), 'wfhDates', coalesce((
      SELECT jsonb_agg(day ORDER BY day) FROM calendar_private.workday_bookings
      WHERE owner_id = p_owner AND day >= p_start AND day < p_end
    ), '[]'::jsonb));
$$;

REVOKE ALL ON FUNCTION public.calendar_write_wfh(uuid,uuid,bigint,date,date),
  public.calendar_wfh_month(uuid,date), public.calendar_workspace(uuid,date,date,date),
  calendar_private.reject_holiday_wfh_conflict()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_write_wfh(uuid,uuid,bigint,date,date),
  public.calendar_wfh_month(uuid,date), public.calendar_workspace(uuid,date,date,date) TO service_role;

COMMIT;
