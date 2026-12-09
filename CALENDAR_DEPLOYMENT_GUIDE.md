# Calendar deployment and recovery

Deployment requires owner approval after verification in an isolated Supabase environment. Production integration remains pending.

## Migration and API inventory

| Migration | Contents |
| --- | --- |
| `20261208010000_calendar_private.sql` | Private schema, workspaces, policy versions, events, command receipts, date projection |
| `20261208020000_calendar_wfh.sql` | Date bookings, history, monthly accounting, holiday conflict checks |
| `20261208030000_calendar_leave.sql` | Leave years, leave requests, charge calculation and reconciliation |
| `20261208040000_calendar_planner.sql` | Bounded planner input with month balances and adjacent WFH dates |
| `20261208050000_calendar_import.sql` | Stable source mapping and transactional event imports |
| `20261208060000_calendar_controls.sql` | In-app reminders and effective policy commands |
| `20261208070000_calendar_notifications.sql` | Opt-in, durable queue, leases, retries and attempt history |
| `20261208080000_calendar_plan_booking.sql` | Atomic booking of selected planner dates |

`GET /api/admin/calendar` supplies bounded data, planner input, controls, email preferences and selected ICS output. `POST /api/admin/calendar` saves events, WFH, leave, planner batches, policy, reminders, preferences and import preview/commit. `POST /api/admin/calendar/dispatch` is the separately authenticated scheduler entry point.

## Environment and sequencing

1. Verify staging Supabase is isolated. Provision an owner and a second test account, both with synthetic verified email addresses. Apply the eight migrations in order. Confirm API exposure lists omit `calendar_private` and inspect RPC grants.
2. Configure the existing Supabase URL, anonymous/publishable key, service-role key and `ADMIN_USER_ID`. Run full browser/API role checks, concurrent booking, public cache inspection, performance and private recovery. Resolve dependency advisories using a compatible upgrade reviewed independently.
3. Validate Apple Calendar and Google Calendar with synthetic all-day, timed, Bengali-title and tentative exports. Verify the employer file by preview with no production write.
4. Establish a tested private database backup and approved staging result. After approval, apply migrations to production and deploy the reviewed revision. Verify access before importing calendar records through Studio.
5. If email is separately approved, set `CALENDAR_EMAIL_ENABLED=true`, `CALENDAR_SCHEDULER_SECRET` (random with at least 32 characters), `RESEND_API_KEY`, `CALENDAR_EMAIL_FROM` or `RESEND_DEFAULT_SENDER`, and an HTTPS `NEXT_PUBLIC_SITE_URL`. Configure the scheduler secret separately in the scheduling environment. Verify with a test recipient before owner opt-in.

## Scheduling and cost

Supabase Cron can trigger the dedicated HTTPS worker every five minutes using an approved secret store and HTTP job. No cron is installed automatically. A successful poll can still be delayed by scheduling, network, provider or queue conditions. Delayed jobs retry after five minutes with exponential backoff, up to four attempts. The worker retires uncertain retries before Resend's 24-hour idempotency window expires. [Supabase Cron](https://supabase.com/docs/guides/cron) · [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys)

GitHub Actions already runs lead and database workflows, but scheduled runs can be delayed or dropped, and inactive public repositories may have scheduled workflows disabled. Legacy Vercel Cron on Hobby is daily with an hourly window. Current Vercel scheduling plans and eligibility should be checked before switching. Supabase database/network consumption, Vercel function usage and Resend sends count toward their respective quotas. No extra subscription is required by the code. Actual cost depends on the deployed accounts and chosen scheduler interval. [GitHub schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) · [Vercel Cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)

## Rollback

Disable dispatch and remove the scheduled trigger first. Roll back the application revision if necessary. Keep the private schema, access restrictions and data intact. Restore the approved database backup into a separate private staging environment before recovery. Compare owner UUIDs and record counts, rerun role checks, and keep email disabled during restoration so historical jobs cannot be replayed against a real recipient.
