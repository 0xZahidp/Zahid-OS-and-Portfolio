# Calendar implementation decisions

- Studio Calendar is a dynamically loaded private tab at `/admin?tab=calendar`. Every data operation derives the owner UUID from Supabase-verified admin identity and a matching AAL2 token.
- Dhaka civil dates determine holiday, WFH and leave accounting. All-day records use exclusive ends. WFH counts as work and planned physical attendance is computed from the schedule. The system has no attendance check-in feed.
- Policy versions begin on a month boundary. Saturday/Sunday and two WFH bookings apply before the first version. Edits that invalidate committed WFH or leave fail transactionally. The owner resolves conflicts and retries.
- Leave setup accepts a whole-day entitlement and previously consumed whole days. Each leave year has its own balance. Carryover is disabled. The setup state leaves Calendar and WFH usable.
- Undetermined holidays use null dates. Dated office entries retain the dates supplied by the owner. Only the confirmed holiday category adds an office closure.
- Calendar planners calculate recommendations from the same workday projection and balances used for booking. Tentative scenarios remain advisory. Booking uses exact selected dates and the planner revision inside a single transaction.
- Import namespaces are user-entered source names. Spreadsheet IDs and ICS UIDs are preserved. Reusing the same source name and ID updates its existing event.
- Delivery uses the verified Studio email address after opt-in. Reminders created with an absolute due time retain that time if a linked event moves. Live dispatch additionally requires explicit server configuration.
- Proposed scheduling uses Supabase Cron with a narrowly scoped HTTPS call every five minutes. Delay and interruption remain possible, and provider idempotency is time-bounded. [Supabase Cron](https://supabase.com/docs/guides/cron) · [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys)
