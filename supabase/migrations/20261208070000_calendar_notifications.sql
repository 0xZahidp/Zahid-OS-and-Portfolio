BEGIN;

CREATE TABLE calendar_private.notification_preferences (
  owner_id uuid PRIMARY KEY REFERENCES calendar_private.workspaces ON DELETE CASCADE,
  email_enabled boolean NOT NULL DEFAULT false,
  opted_in_at timestamptz
);
CREATE TABLE calendar_private.notification_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  reminder_id uuid NOT NULL,
  due_at timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'claimed', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  first_claimed_at timestamptz,
  eligible_at timestamptz NOT NULL,
  lease_until timestamptz,
  claim_token uuid,
  UNIQUE (owner_id, reminder_id, due_at),
  FOREIGN KEY (owner_id, reminder_id) REFERENCES calendar_private.reminders (owner_id, id) ON DELETE CASCADE
);
CREATE INDEX calendar_job_due ON calendar_private.notification_jobs (owner_id, eligible_at) WHERE state IN ('pending', 'claimed');
CREATE TABLE calendar_private.notification_attempts (
  job_id uuid NOT NULL REFERENCES calendar_private.notification_jobs ON DELETE CASCADE,
  attempt integer NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  result text NOT NULL CHECK (result IN ('claimed', 'sent', 'retry', 'failed', 'expired')),
  PRIMARY KEY (job_id, attempt)
);
ALTER TABLE calendar_private.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_private.notification_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_private.notification_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON calendar_private.notification_preferences, calendar_private.notification_jobs,
  calendar_private.notification_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON calendar_private.notification_preferences, calendar_private.notification_jobs,
  calendar_private.notification_attempts TO service_role;

CREATE FUNCTION public.calendar_email_preferences(p_owner uuid, p_enabled boolean DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF p_enabled IS NOT NULL THEN
    INSERT INTO calendar_private.workspaces (owner_id) VALUES (p_owner) ON CONFLICT DO NOTHING;
    PERFORM FROM calendar_private.workspaces WHERE owner_id = p_owner FOR UPDATE;
    INSERT INTO calendar_private.notification_preferences VALUES (p_owner, p_enabled, CASE WHEN p_enabled THEN now() END)
    ON CONFLICT (owner_id) DO UPDATE SET email_enabled = excluded.email_enabled,
      opted_in_at = CASE WHEN NOT calendar_private.notification_preferences.email_enabled THEN excluded.opted_in_at
        WHEN NOT excluded.email_enabled THEN NULL ELSE calendar_private.notification_preferences.opted_in_at END;
  END IF;
  RETURN jsonb_build_object('enabled', coalesce((
    SELECT email_enabled FROM calendar_private.notification_preferences WHERE owner_id = p_owner
  ), false), 'history', coalesce((
    SELECT jsonb_agg(to_jsonb(h) ORDER BY h.due_at DESC)
    FROM (SELECT j.due_at, j.state, j.attempts FROM calendar_private.notification_jobs j
      WHERE j.owner_id = p_owner ORDER BY j.due_at DESC LIMIT 30) h
  ), '[]'::jsonb));
END;
$$;

CREATE FUNCTION public.calendar_claim_notifications(p_owner uuid)
RETURNS TABLE (id uuid, token uuid) LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  INSERT INTO calendar_private.notification_jobs (owner_id, reminder_id, due_at, eligible_at)
  SELECT r.owner_id, r.id, r.due_at, r.due_at
  FROM calendar_private.reminders r JOIN calendar_private.notification_preferences p USING (owner_id)
  LEFT JOIN calendar_private.events e ON e.owner_id = r.owner_id AND e.id = r.event_id
  WHERE r.owner_id = p_owner AND p.email_enabled AND r.state = 'open'
    AND r.due_at >= p.opted_in_at AND r.due_at <= now() AND (r.event_id IS NULL OR e.status <> 'cancelled')
    AND NOT EXISTS (SELECT FROM calendar_private.notification_jobs j
      WHERE j.owner_id = r.owner_id AND j.reminder_id = r.id AND j.due_at = r.due_at)
  ORDER BY r.due_at LIMIT 50
  ON CONFLICT (owner_id, reminder_id, due_at) DO NOTHING;

  WITH expired AS (
    UPDATE calendar_private.notification_jobs j SET state = 'failed', claim_token = NULL
    WHERE j.owner_id = p_owner AND j.state IN ('pending', 'claimed')
      AND (j.first_claimed_at < now() - interval '20 hours' OR (j.attempts >= 4 AND j.lease_until <= now()))
    RETURNING j.id, j.attempts
  )
  UPDATE calendar_private.notification_attempts a SET result = 'expired'
  FROM expired WHERE a.job_id = expired.id AND a.attempt = expired.attempts AND a.result = 'claimed';

  RETURN QUERY WITH candidates AS (
    SELECT j.id
    FROM calendar_private.notification_jobs j
    JOIN calendar_private.notification_preferences p ON p.owner_id = j.owner_id AND p.email_enabled
    JOIN calendar_private.reminders r ON r.owner_id = j.owner_id AND r.id = j.reminder_id
    LEFT JOIN calendar_private.events e ON e.owner_id = r.owner_id AND e.id = r.event_id
    WHERE j.owner_id = p_owner AND j.due_at >= p.opted_in_at AND j.due_at = r.due_at AND r.state = 'open'
      AND (r.event_id IS NULL OR e.status <> 'cancelled')
      AND j.eligible_at <= now() AND (j.state = 'pending' OR (j.state = 'claimed' AND j.lease_until <= now()))
    ORDER BY j.eligible_at LIMIT 5 FOR UPDATE OF j SKIP LOCKED
  ), claimed AS (
    UPDATE calendar_private.notification_jobs j SET state = 'claimed', attempts = j.attempts + 1,
      claim_token = gen_random_uuid(), first_claimed_at = coalesce(j.first_claimed_at, now()),
      lease_until = now() + interval '5 minutes'
    FROM candidates WHERE j.id = candidates.id RETURNING j.id, j.claim_token, j.attempts
  ), audit AS (
    INSERT INTO calendar_private.notification_attempts (job_id, attempt, result)
    SELECT claimed.id, claimed.attempts, 'claimed' FROM claimed
  )
  SELECT claimed.id, claimed.claim_token FROM claimed;
END;
$$;

CREATE FUNCTION public.calendar_finish_notification(p_owner uuid, p_job uuid, p_token uuid, p_result text)
RETURNS boolean LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  attempt_number integer;
BEGIN
  IF p_result NOT IN ('sent', 'retry', 'failed') OR p_result IS NULL THEN RETURN false; END IF;
  UPDATE calendar_private.notification_jobs
  SET state = CASE WHEN p_result = 'retry' AND attempts < 4 THEN 'pending'
                   WHEN p_result = 'sent' THEN 'sent' ELSE 'failed' END,
    eligible_at = now() + (interval '5 minutes' * power(2, attempts - 1)),
    claim_token = NULL
  WHERE id = p_job AND owner_id = p_owner AND state = 'claimed' AND claim_token = p_token
  RETURNING attempts INTO attempt_number;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE calendar_private.notification_attempts SET result = p_result
    WHERE job_id = p_job AND attempt = attempt_number;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.calendar_email_preferences(uuid,boolean),
  public.calendar_claim_notifications(uuid), public.calendar_finish_notification(uuid,uuid,uuid,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_email_preferences(uuid,boolean),
  public.calendar_claim_notifications(uuid), public.calendar_finish_notification(uuid,uuid,uuid,text) TO service_role;
COMMIT;
