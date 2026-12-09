BEGIN;

CREATE TABLE calendar_private.leave_years (
  owner_id uuid NOT NULL REFERENCES calendar_private.workspaces ON DELETE CASCADE,
  starts date NOT NULL,
  ends date NOT NULL,
  entitlement smallint NOT NULL CHECK (entitlement BETWEEN 0 AND 366),
  opening_used smallint NOT NULL CHECK (opening_used BETWEEN 0 AND entitlement),
  PRIMARY KEY (owner_id, starts),
  CHECK (ends - starts BETWEEN 1 AND 366)
);
CREATE TABLE calendar_private.leave_requests (
  owner_id uuid NOT NULL REFERENCES calendar_private.workspaces ON DELETE CASCADE,
  id uuid NOT NULL,
  starts date NOT NULL,
  ends date NOT NULL,
  cancelled boolean NOT NULL DEFAULT false,
  PRIMARY KEY (owner_id, id),
  CHECK (ends - starts BETWEEN 1 AND 366)
);
ALTER TABLE calendar_private.leave_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_private.leave_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON calendar_private.leave_years, calendar_private.leave_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON calendar_private.leave_years, calendar_private.leave_requests TO service_role;

-- Leave charges are projected from request ranges and the same closure engine as WFH.
CREATE FUNCTION calendar_private.charged_leave(p_owner uuid)
RETURNS TABLE (day date, request_id uuid) LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT projection.day, request.id
  FROM calendar_private.leave_requests request
  CROSS JOIN LATERAL calendar_private.project_days(p_owner, request.starts, request.ends) projection
  WHERE request.owner_id = p_owner AND NOT request.cancelled
    AND NOT projection.weekend AND jsonb_array_length(projection.holidays) = 0;
$$;

CREATE FUNCTION calendar_private.validate_leave(p_owner uuid)
RETURNS void LANGUAGE plpgsql STABLE SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
    SELECT FROM calendar_private.charged_leave(p_owner) c
    LEFT JOIN calendar_private.leave_years y ON y.owner_id = p_owner AND c.day >= y.starts AND c.day < y.ends
    LEFT JOIN calendar_private.workday_bookings w ON w.owner_id = p_owner AND w.day = c.day
    GROUP BY c.day HAVING count(*) > 1 OR bool_or(y.starts IS NULL OR w.day IS NOT NULL)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Resolve overlapping bookings or configure a leave year for every charged date';
  END IF;
  IF EXISTS (
    SELECT FROM calendar_private.leave_years y
    LEFT JOIN calendar_private.charged_leave(p_owner) c ON c.day >= y.starts AND c.day < y.ends
    WHERE y.owner_id = p_owner
    GROUP BY y.starts, y.entitlement, y.opening_used HAVING count(c.day) + y.opening_used > y.entitlement
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'The leave allowance is exhausted';
  END IF;
END;
$$;

CREATE FUNCTION calendar_private.recheck_leave()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  PERFORM calendar_private.validate_leave(NEW.owner_id);
  RETURN NEW;
END;
$$;
CREATE TRIGGER calendar_validate_wfh_leave AFTER INSERT OR UPDATE ON calendar_private.workday_bookings
  FOR EACH ROW EXECUTE FUNCTION calendar_private.recheck_leave();
CREATE TRIGGER calendar_validate_holiday_leave AFTER INSERT OR UPDATE ON calendar_private.events
  FOR EACH ROW EXECUTE FUNCTION calendar_private.recheck_leave();

CREATE FUNCTION public.calendar_write_leave(p_owner uuid, p_request uuid, p_revision bigint,
  p_operation text, p_id uuid, p_start date, p_end date, p_allowance smallint, p_opening smallint)
RETURNS bigint LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  current_revision bigint;
  receipt calendar_private.command_receipts%ROWTYPE;
  command jsonb := jsonb_build_object('type', 'leave', 'operation', p_operation, 'id', p_id,
    'start', p_start, 'end', p_end, 'allowance', p_allowance, 'opening', p_opening);
BEGIN
  IF p_request IS NULL OR p_revision IS NULL OR p_operation IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid leave command';
  END IF;
  INSERT INTO calendar_private.workspaces (owner_id) VALUES (p_owner) ON CONFLICT DO NOTHING;
  SELECT revision INTO STRICT current_revision FROM calendar_private.workspaces WHERE owner_id = p_owner FOR UPDATE;
  SELECT * INTO receipt FROM calendar_private.command_receipts WHERE owner_id = p_owner AND request_id = p_request;
  IF FOUND THEN
    IF receipt.command <> command THEN RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar request already used'; END IF;
    RETURN receipt.revision;
  END IF;
  IF p_revision <> current_revision THEN RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar changed'; END IF;

  IF p_operation = 'cancel' THEN
    UPDATE calendar_private.leave_requests SET cancelled = true WHERE owner_id = p_owner AND id = p_id;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Leave request not found'; END IF;
  ELSE
    IF p_start IS NULL OR p_end IS NULL OR p_end - p_start NOT BETWEEN 1 AND 366 THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Choose a date range of up to 366 days';
    END IF;
    IF p_operation = 'year' THEN
      IF EXISTS (SELECT FROM calendar_private.leave_years
        WHERE owner_id = p_owner AND starts <> p_start AND starts < p_end AND ends > p_start)
      THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Leave years must not overlap'; END IF;
      INSERT INTO calendar_private.leave_years VALUES (p_owner, p_start, p_end, p_allowance, p_opening)
      ON CONFLICT (owner_id, starts) DO UPDATE SET ends = excluded.ends, entitlement = excluded.entitlement,
        opening_used = excluded.opening_used;
    ELSIF p_operation = 'book' THEN
      IF NOT EXISTS (SELECT FROM calendar_private.project_days(p_owner, p_start, p_end)
        WHERE NOT weekend AND jsonb_array_length(holidays) = 0)
      THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'The request has no chargeable working days'; END IF;
      INSERT INTO calendar_private.leave_requests VALUES (p_owner, p_id, p_start, p_end, false);
    ELSE
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Unknown leave command';
    END IF;
  END IF;
  PERFORM calendar_private.validate_leave(p_owner);
  UPDATE calendar_private.workspaces SET revision = revision + 1 WHERE owner_id = p_owner RETURNING revision INTO current_revision;
  INSERT INTO calendar_private.command_receipts VALUES (p_owner, p_request, command, current_revision);
  RETURN current_revision;
END;
$$;

CREATE OR REPLACE FUNCTION public.calendar_workspace(p_owner uuid, p_start date, p_end date, p_month date)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH leave AS MATERIALIZED (SELECT * FROM calendar_private.charged_leave(p_owner)),
       clock AS (SELECT (now() AT TIME ZONE 'Asia/Dhaka')::date AS today)
  SELECT public.calendar_range(p_owner, p_start, p_end) ||
    jsonb_build_object('wfh', public.calendar_wfh_month(p_owner, p_month), 'wfhDates', coalesce((
      SELECT jsonb_agg(day ORDER BY day) FROM calendar_private.workday_bookings
      WHERE owner_id = p_owner AND day >= p_start AND day < p_end
    ), '[]'::jsonb), 'leaveDates', coalesce((
      SELECT jsonb_agg(day ORDER BY day) FROM leave WHERE day >= p_start AND day < p_end
    ), '[]'::jsonb), 'leaveYears', coalesce((
      SELECT jsonb_agg(to_jsonb(summary) ORDER BY summary.starts) FROM (
        SELECT y.starts, y.ends, y.entitlement, y.opening_used,
          y.opening_used + count(l.day) FILTER (WHERE l.day <= clock.today) AS used,
          count(l.day) FILTER (WHERE l.day > clock.today) AS reserved,
          y.entitlement - y.opening_used - count(l.day) AS remaining
        FROM calendar_private.leave_years y CROSS JOIN clock
        LEFT JOIN leave l ON l.day >= y.starts AND l.day < y.ends
        WHERE y.owner_id = p_owner AND y.starts < p_end AND y.ends > p_start
        GROUP BY y.starts, y.ends, y.entitlement, y.opening_used
      ) summary
    ), '[]'::jsonb), 'leaveRequests', coalesce((
      SELECT jsonb_agg(to_jsonb(r) - 'owner_id' ORDER BY r.starts, r.id)
      FROM calendar_private.leave_requests r
      WHERE r.owner_id = p_owner AND r.starts < p_end AND r.ends > p_start
    ), '[]'::jsonb));
$$;

REVOKE ALL ON FUNCTION calendar_private.charged_leave(uuid), calendar_private.validate_leave(uuid),
  calendar_private.recheck_leave(), public.calendar_write_leave(uuid,uuid,bigint,text,uuid,date,date,smallint,smallint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION calendar_private.charged_leave(uuid), calendar_private.validate_leave(uuid),
  public.calendar_write_leave(uuid,uuid,bigint,text,uuid,date,date,smallint,smallint) TO service_role;
COMMIT;
