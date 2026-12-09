-- Run after the calendar migration on a disposable database with Supabase roles.
BEGIN;
INSERT INTO auth.users (id) VALUES
  ('ee020000-0000-4000-8000-000000000001'), ('ee020000-0000-4000-8000-000000000002');

DO $$
BEGIN
  IF has_schema_privilege('anon', 'calendar_private', 'USAGE')
    OR has_schema_privilege('authenticated', 'calendar_private', 'USAGE')
    OR has_function_privilege('anon', 'public.calendar_range(uuid,date,date)', 'EXECUTE')
    OR has_function_privilege('authenticated', 'public.calendar_write_event(uuid,uuid,bigint,jsonb)', 'EXECUTE')
  THEN RAISE EXCEPTION 'Unexpected browser-role calendar access'; END IF;
END;
$$;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  owner_id uuid := 'ee020000-0000-4000-8000-000000000001';
  request_id uuid := 'ee020000-0000-4000-8000-000000000003';
  event jsonb := '{"id":"ee020000-0000-4000-8000-000000000004","kind":"holiday","status":"confirmed","title":"Synthetic closure","start_date":"2028-01-01","end_date":"2028-01-02"}';
  snapshot jsonb;
BEGIN
  IF public.calendar_write_event(owner_id, request_id, 0, event) <> 1
    OR public.calendar_write_event(owner_id, request_id, 0, event) <> 1
  THEN RAISE EXCEPTION 'Event write or idempotent retry failed'; END IF;

  BEGIN
    PERFORM public.calendar_write_event(owner_id, gen_random_uuid(), 0, event);
    RAISE EXCEPTION 'A stale revision succeeded';
  EXCEPTION WHEN serialization_failure THEN NULL;
  END;

  PERFORM public.calendar_write_event(owner_id, gen_random_uuid(), 1, jsonb_build_object(
    'id', gen_random_uuid(), 'kind', 'holiday', 'status', 'undetermined', 'title', 'Pending synthetic closure'
  ));
  snapshot := public.calendar_range(owner_id, '2028-01-01', '2028-01-03');
  IF jsonb_array_length(snapshot -> 'events') <> 2
    OR snapshot #>> '{days,0,weekend}' <> 'true'
    OR jsonb_array_length(snapshot #> '{days,0,holidays}') <> 1
    OR jsonb_array_length(snapshot #> '{days,1,holidays}') <> 0
  THEN RAISE EXCEPTION 'Unexpected date projection or pending holiday visibility'; END IF;

  IF jsonb_array_length(public.calendar_range('ee020000-0000-4000-8000-000000000002',
    '2028-01-01', '2028-01-03') -> 'events') <> 0
  THEN RAISE EXCEPTION 'Calendar read crossed owner boundaries'; END IF;

  BEGIN
    PERFORM public.calendar_range(owner_id, '2028-01-01', '2030-01-01');
    RAISE EXCEPTION 'Unbounded calendar range succeeded';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
END;
$$;

DO $$
DECLARE
  owner_id uuid := 'ee020000-0000-4000-8000-000000000002';
  revision bigint := 0;
BEGIN
  revision := public.calendar_write_wfh(owner_id, gen_random_uuid(), revision, NULL, '2026-12-25');
  revision := public.calendar_write_wfh(owner_id, gen_random_uuid(), revision, NULL, '2026-12-28');
  IF (public.calendar_wfh_month(owner_id, '2026-12-01') ->> 'remaining')::int <> 0 THEN
    RAISE EXCEPTION 'Friday and Monday failed to consume exactly two December slots';
  END IF;
  BEGIN
    PERFORM public.calendar_write_wfh(owner_id, gen_random_uuid(), revision, NULL, '2026-12-31');
    RAISE EXCEPTION 'A third WFH booking succeeded';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'The monthly WFH allowance is exhausted' THEN RAISE; END IF;
  END;
  revision := public.calendar_write_wfh(owner_id, gen_random_uuid(), revision, '2026-12-25', '2026-12-31');
  BEGIN
    PERFORM public.calendar_write_wfh(owner_id, gen_random_uuid(), revision, NULL, '2027-01-01');
    RAISE EXCEPTION 'A consecutive WFH booking succeeded';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'WFH dates must be unique and nonconsecutive' THEN RAISE; END IF;
  END;
  revision := public.calendar_write_wfh(owner_id, gen_random_uuid(), revision, '2026-12-31', NULL);
  IF (public.calendar_wfh_month(owner_id, '2026-12-01') ->> 'remaining')::int <> 1 THEN
    RAISE EXCEPTION 'Cancellation failed to restore one slot';
  END IF;
  revision := public.calendar_write_wfh(owner_id, gen_random_uuid(), revision, NULL, '2027-01-01');
  BEGIN
    PERFORM public.calendar_write_wfh(owner_id, gen_random_uuid(), revision, NULL, '2027-01-02');
    RAISE EXCEPTION 'A weekend WFH booking succeeded';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'WFH requires a scheduled working day' THEN RAISE; END IF;
  END;
  IF jsonb_array_length(public.calendar_workspace(owner_id, '2027-01-01', '2027-02-01',
    '2027-01-01') -> 'leaveYears') <> 0 THEN
    RAISE EXCEPTION 'An unconfigured leave year appeared';
  END IF;
  revision := public.calendar_write_leave(owner_id, gen_random_uuid(), revision, 'year', NULL,
    '2027-01-01', '2028-01-01', 2::smallint, 1::smallint);
  BEGIN
    PERFORM public.calendar_write_leave(owner_id, gen_random_uuid(), revision, 'book', gen_random_uuid(),
      '2027-01-01', '2027-01-02', NULL, NULL);
    RAISE EXCEPTION 'Leave overlapping WFH succeeded';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Resolve overlapping bookings or configure a leave year for every charged date' THEN RAISE; END IF;
  END;
  revision := public.calendar_write_leave(owner_id, gen_random_uuid(), revision, 'book',
    'ee020000-0000-4000-8000-000000000010', '2027-01-08', '2027-01-11', NULL, NULL);
  IF public.calendar_workspace(owner_id, '2027-01-01', '2027-02-01', '2027-01-01')
    #>> '{leaveYears,0,remaining}' <> '0' THEN RAISE EXCEPTION 'Leave failed to charge exactly one working day'; END IF;
  BEGIN
    PERFORM public.calendar_write_wfh(owner_id, gen_random_uuid(), revision, NULL, '2027-01-08');
    RAISE EXCEPTION 'WFH overlapping leave succeeded';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Resolve overlapping bookings or configure a leave year for every charged date' THEN RAISE; END IF;
  END;
  revision := public.calendar_write_leave(owner_id, gen_random_uuid(), revision, 'cancel',
    'ee020000-0000-4000-8000-000000000010', NULL, NULL, NULL, NULL);
  IF public.calendar_workspace(owner_id, '2027-01-01', '2027-02-01', '2027-01-01')
    #>> '{leaveYears,0,remaining}' <> '1' THEN RAISE EXCEPTION 'Cancellation did not restore leave'; END IF;
END;
$$;

DO $$
DECLARE
  owner_id uuid := 'ee020000-0000-4000-8000-000000000001';
  revision bigint := 2;
  request_id uuid := gen_random_uuid();
  events jsonb := '[{"externalId":"0012","title":"Synthetic import","kind":"office","status":"confirmed","start_date":"2028-01-03","end_date":"2028-01-04"}]';
BEGIN
  revision := public.calendar_import_events(owner_id, request_id, revision, 'test-source', events);
  IF public.calendar_import_events(owner_id, request_id, 2, 'test-source', events) <> revision THEN
    RAISE EXCEPTION 'Import retry failed';
  END IF;
  revision := public.calendar_import_events(owner_id, gen_random_uuid(), revision, 'test-source',
    jsonb_set(events, '{0,title}', '"Updated synthetic import"'));
  IF jsonb_array_length(public.calendar_range(owner_id, '2028-01-03', '2028-01-04') -> 'events') <> 2 THEN
    RAISE EXCEPTION 'Import created a duplicate';
  END IF;
  revision := public.calendar_write_control(owner_id, gen_random_uuid(), revision, 'reminder',
    jsonb_build_object('id', gen_random_uuid(), 'title', 'Synthetic reminder', 'state', 'open', 'due_at', '2028-01-01T08:00:00+06:00'));
  IF jsonb_array_length(public.calendar_controls(owner_id) -> 'reminders') <> 1 THEN
    RAISE EXCEPTION 'Reminder command failed';
  END IF;
  revision := public.calendar_write_control(owner_id, gen_random_uuid(), revision, 'policy',
    '{"effective_from":"2028-01-01","weekend":[5,6],"wfh_quota":1}');
  IF public.calendar_workspace(owner_id, '2028-01-01', '2028-01-10', '2028-01-01')
    #>> '{wfh,quota}' <> '1' THEN RAISE EXCEPTION 'Effective policy did not change the WFH quota'; END IF;
  IF public.calendar_import_matches(owner_id, 'test-source', ARRAY['0012']) <> ARRAY['0012'] OR
    public.calendar_studio(owner_id, '2028-01-01', '2028-01-10', '2028-01-01') ->> 'todayStatus' IS NULL
  THEN RAISE EXCEPTION 'The dashboard or import match projection was missing'; END IF;
  BEGIN
    PERFORM public.calendar_book_plan(owner_id, gen_random_uuid(), revision,
      ARRAY['2028-01-03','2028-01-05']::date[], 'wfh');
    RAISE EXCEPTION 'A plan that exceeded the monthly WFH quota committed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'The monthly WFH allowance is exhausted' THEN RAISE; END IF;
  END;
  IF (public.calendar_wfh_month(owner_id, '2028-01-01') ->> 'remaining')::int <> 1
  THEN RAISE EXCEPTION 'A failed plan left a partial WFH booking'; END IF;
END;
$$;

DO $$
DECLARE
  owner_id uuid := 'ee020000-0000-4000-8000-000000000001';
  reminder_id uuid := gen_random_uuid();
  job record;
  retry_job record;
BEGIN
  PERFORM public.calendar_email_preferences(owner_id, true);
  INSERT INTO calendar_private.reminders (owner_id, id, title, due_at, state)
    VALUES (owner_id, reminder_id, 'Synthetic due reminder', now(), 'open');
  SELECT * INTO STRICT job FROM public.calendar_claim_notifications(owner_id);
  IF EXISTS (SELECT FROM public.calendar_claim_notifications(owner_id))
  THEN RAISE EXCEPTION 'A leased notification was claimed twice'; END IF;
  IF public.calendar_finish_notification(owner_id, job.id, gen_random_uuid(), 'sent')
  THEN RAISE EXCEPTION 'An invalid lease token was accepted'; END IF;
  IF NOT public.calendar_finish_notification(owner_id, job.id, job.token, 'retry')
  THEN RAISE EXCEPTION 'The valid lease did not record a retry'; END IF;
  IF EXISTS (SELECT FROM public.calendar_claim_notifications(owner_id))
  THEN RAISE EXCEPTION 'Retry was claimed before its backoff'; END IF;
  UPDATE calendar_private.notification_jobs SET eligible_at = now() WHERE id = job.id;
  SELECT * INTO STRICT retry_job FROM public.calendar_claim_notifications(owner_id);
  IF retry_job.id <> job.id OR retry_job.token = job.token
  THEN RAISE EXCEPTION 'Retry did not preserve provider deduplication identity'; END IF;
  IF NOT public.calendar_finish_notification(owner_id, retry_job.id, retry_job.token, 'sent')
    OR EXISTS (SELECT FROM public.calendar_claim_notifications(owner_id))
  THEN RAISE EXCEPTION 'Sent notification was eligible again'; END IF;
  IF public.calendar_email_preferences(owner_id) #>> '{history,0,attempts}' <> '2'
  THEN RAISE EXCEPTION 'Delivery attempt history was incorrect'; END IF;
END;
$$;
ROLLBACK;
