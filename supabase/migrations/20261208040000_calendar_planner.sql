BEGIN;
CREATE FUNCTION public.calendar_planner(p_owner uuid, p_start date, p_end date)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT public.calendar_workspace(p_owner, p_start, p_end, p_start) ||
    jsonb_build_object(
      'wfhBalances', (
        SELECT jsonb_object_agg(to_char(month, 'YYYY-MM'), public.calendar_wfh_month(p_owner, month::date) -> 'remaining')
        FROM generate_series(date_trunc('month', p_start::timestamp),
          date_trunc('month', (p_end - 1)::timestamp), interval '1 month') AS month
        WHERE p_end - p_start BETWEEN 1 AND 366
      ),
      'neighborWfh', coalesce((
        SELECT jsonb_agg(day ORDER BY day) FROM calendar_private.workday_bookings
        WHERE owner_id = p_owner AND day BETWEEN p_start - 1 AND p_end
      ), '[]'::jsonb)
    );
$$;
REVOKE ALL ON FUNCTION public.calendar_planner(uuid,date,date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_planner(uuid,date,date) TO service_role;
COMMIT;
