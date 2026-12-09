import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { supabaseServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function respond(status: number, body: object = {}) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest) {
  const secret = process.env.CALENDAR_SCHEDULER_SECRET;
  if (!secret || secret.length < 32) return respond(403);
  const configured = Buffer.from(`Bearer ${secret}`);
  const supplied = Buffer.from(req.headers.get('Authorization') ?? '');
  if (configured.length !== supplied.length || !timingSafeEqual(configured, supplied)) return respond(403);
  if (process.env.CALENDAR_EMAIL_ENABLED !== 'true') return respond(503);

  const owner = process.env.ADMIN_USER_ID?.trim();
  const key = process.env.RESEND_API_KEY;
  const from = process.env.CALENDAR_EMAIL_FROM || process.env.RESEND_DEFAULT_SENDER;
  if (!owner || !key || !from || !process.env.NEXT_PUBLIC_SITE_URL) return respond(503);
  try {
    const link = new URL('/admin?tab=calendar', process.env.NEXT_PUBLIC_SITE_URL);
    if (link.protocol !== 'https:' || link.username || link.password) return respond(503);
    const db = supabaseServer();
    const user = await db.auth.admin.getUserById(owner);
    const email = user.data.user?.email_confirmed_at ? user.data.user.email : null;
    if (user.error || !email) return respond(503);
    const claim = await db.rpc('calendar_claim_notifications', { p_owner: owner });
    if (claim.error) return respond(503);

    const resend = new Resend(key);
    const outcomes = await Promise.all((claim.data as { id: string; token: string }[]).map(async (job) => {
      let result: 'sent' | 'retry' | 'failed' = 'retry';
      try {
        const preferences = await db.rpc('calendar_email_preferences', { p_owner: owner });
        if (preferences.error) throw new Error('Could not verify email preferences');
        if (!preferences.data.enabled) result = 'failed';
        else {
          const response = await resend.emails.send({
            from, to: [email], subject: 'FolioFrame Calendar reminder',
            text: `A reminder is due in your private calendar. Open Studio: ${link.href}`,
          }, { idempotencyKey: `calendar/${job.id}` });
          if (!response.error && response.data?.id) result = 'sent';
          else if (response.error && response.error.statusCode !== null &&
            response.error.statusCode < 500 && ![409, 429].includes(response.error.statusCode)) result = 'failed';
        }
      } catch {
        // Retry safely within the provider's idempotency window.
      }
      const completed = await db.rpc('calendar_finish_notification', {
        p_owner: owner, p_job: job.id, p_token: job.token, p_result: result,
      });
      return !completed.error && completed.data === true;
    }));
    return outcomes.every(Boolean) ? respond(200, { processed: outcomes.length }) : respond(503);
  } catch {
    return respond(503);
  }
}
