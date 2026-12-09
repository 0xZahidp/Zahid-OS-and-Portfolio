BEGIN;
CREATE FUNCTION public.calendar_book_plan(p_owner uuid, p_request uuid, p_revision bigint, p_days date[], p_kind text)
RETURNS bigint LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  current_revision bigint;
  receipt calendar_private.command_receipts%ROWTYPE;
  requested date;
  command jsonb := jsonb_build_object('type', 'plan', 'days', p_days, 'kind', p_kind);
  first_day date;
  last_day date;
BEGIN
  IF p_request IS NULL OR p_revision IS NULL OR p_kind IS NULL OR p_kind NOT IN ('leave','wfh') OR
     p_days IS NULL OR cardinality(p_days) NOT BETWEEN 1 AND 366 OR
     array_position(p_days, NULL) IS NOT NULL OR cardinality(p_days) <> (SELECT count(DISTINCT d) FROM unnest(p_days) d)
  THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Choose valid planner dates'; END IF;
  INSERT INTO calendar_private.workspaces (owner_id) VALUES (p_owner) ON CONFLICT DO NOTHING;
  SELECT revision INTO STRICT current_revision FROM calendar_private.workspaces WHERE owner_id = p_owner FOR UPDATE;
  SELECT * INTO receipt FROM calendar_private.command_receipts WHERE owner_id = p_owner AND request_id = p_request;
  IF FOUND THEN
    IF receipt.command <> command THEN RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar request already used'; END IF;
    RETURN receipt.revision;
  END IF;
  IF p_revision <> current_revision THEN RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar changed'; END IF;

  SELECT min(d), max(d) INTO first_day, last_day FROM unnest(p_days) d;
  IF last_day - first_day > 365 THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Planner window exceeds 366 days'; END IF;
  IF EXISTS (
    SELECT FROM calendar_private.project_days(p_owner, first_day, last_day + 1) d
    WHERE d.day = ANY(p_days) AND (d.weekend OR jsonb_array_length(d.holidays) > 0)
  ) THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Recalculate your plan for the current workdays'; END IF;
  IF p_kind = 'wfh' THEN
    FOREACH requested IN ARRAY p_days LOOP
      current_revision := public.calendar_write_wfh(p_owner, gen_random_uuid(), current_revision, NULL, requested);
    END LOOP;
  ELSE
    FOR first_day, last_day IN
      SELECT min(d), max(d) FROM (SELECT d, d - row_number() OVER (ORDER BY d)::int AS span FROM unnest(p_days) d) ordered
      GROUP BY span ORDER BY min(d)
    LOOP
      current_revision := public.calendar_write_leave(p_owner, gen_random_uuid(), current_revision, 'book',
        gen_random_uuid(), first_day, last_day + 1, NULL, NULL);
    END LOOP;
  END IF;
  INSERT INTO calendar_private.command_receipts VALUES (p_owner, p_request, command, current_revision);
  RETURN current_revision;
END;
$$;
REVOKE ALL ON FUNCTION public.calendar_book_plan(uuid,uuid,bigint,date[],text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_book_plan(uuid,uuid,bigint,date[],text) TO service_role;

CREATE FUNCTION public.calendar_studio(p_owner uuid, p_start date, p_end date, p_month date)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH clock AS (SELECT (now() AT TIME ZONE 'Asia/Dhaka')::date AS today)
  SELECT public.calendar_workspace(p_owner, p_start, p_end, p_month) ||
    jsonb_build_object('todayStatus', (SELECT CASE
      WHEN d.weekend OR jsonb_array_length(d.holidays) > 0 THEN 'Day off'
      WHEN EXISTS (SELECT FROM calendar_private.charged_leave(p_owner) l WHERE l.day = clock.today) THEN 'Annual leave'
      WHEN EXISTS (SELECT FROM calendar_private.workday_bookings b WHERE b.owner_id = p_owner AND b.day = clock.today)
        THEN 'Working from home'
      ELSE 'Scheduled in office' END
      FROM calendar_private.project_days(p_owner, clock.today, clock.today + 1) d),
    'upcoming', coalesce((
      SELECT jsonb_agg(to_jsonb(item) ORDER BY item.date, item.title)
      FROM (
        SELECT e.id, e.kind, e.title,
          coalesce(e.start_date, (e.starts_at AT TIME ZONE 'Asia/Dhaka')::date) AS date
        FROM calendar_private.events e WHERE e.owner_id = p_owner AND e.status = 'confirmed'
          AND e.kind IN ('office', 'personal')
          AND coalesce(e.start_date, (e.starts_at AT TIME ZONE 'Asia/Dhaka')::date) BETWEEN clock.today AND clock.today + 90
        ORDER BY date, title, id LIMIT 8
      ) item
    ), '[]'::jsonb),
    'upcomingReminders', coalesce((
      SELECT jsonb_agg(to_jsonb(item) ORDER BY item.due_at, item.id)
      FROM (
        SELECT id, title, due_at FROM calendar_private.reminders
        WHERE owner_id = p_owner AND state = 'open' ORDER BY due_at, id LIMIT 5
      ) item
    ), '[]'::jsonb))
  FROM clock;
$$;

CREATE FUNCTION public.calendar_import_matches(p_owner uuid, p_source text, p_ids text[])
RETURNS text[] LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT coalesce(array_agg(external_id ORDER BY external_id), ARRAY[]::text[])
  FROM calendar_private.import_items WHERE owner_id = p_owner AND source = p_source AND external_id = ANY(p_ids);
$$;
REVOKE ALL ON FUNCTION public.calendar_studio(uuid,date,date,date), public.calendar_import_matches(uuid,text,text[])
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_studio(uuid,date,date,date), public.calendar_import_matches(uuid,text,text[])
  TO service_role;
COMMIT;
