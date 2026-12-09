# Calendar implementation checkpoint

The implementation branch is `codex/folioframe-private-calendar`, starting at `6600a3da50b0f91b1957678f76bbd141044df708`. The six pre-existing audit documents remain local and outside implementation commits. The codebase-memory registry has no index for this checkout. Repository verification used direct source inspection.

| Phase | State |
| --- | --- |
| 0 · Repository and environment | Branch created, source and audit reconciled, loopback-only PostgreSQL 18 initialized for synthetic testing. Docker-backed Supabase verification remains open. |
| 1 · Private data and API | Implemented schema, role grants, owner verification and private handlers. Full Supabase Auth plus API verification remains open. |
| 2 · Calendar | Implemented five views, date controls, event category filtering, date projection and pending holidays. The week view uses day columns of agenda entries. |
| 3 · WFH and leave | Implemented transactional limits, editing, cancellation, historical accounting and corrections, and configurable entitlement with no carryover. |
| 4 · Planner and analytics | Implemented vacation and remote planning, tentative scenarios and transactional booking confirmation. Dashboard shows selected-month working/off/in-office dates, WFH and leave balances and the next confirmed closure. |
| 5 · File interchange | Implemented CSV and XLSX tabular import, basic ICS import, exact-source updates and private ICS download. Recurring and non-UTC timed ICS forms require review and are rejected. |
| 6 · Reminders | Implemented standalone and event-linked reminders, opt-in, durable jobs, dispatch endpoint and retry history. Hosted scheduler and provider integration approval remain pending. |
| 7–9 · Readiness | Local tests and screenshots are documented separately. End-to-end hosted isolation, compatibility, recovery and production review remain open. |

Resume on this branch. Start with [test results](CALENDAR_TEST_REPORT.md), [security checks](CALENDAR_SECURITY_REPORT.md) and the [deployment gate](CALENDAR_DEPLOYMENT_GUIDE.md). Complete the remaining checks in a separately verified Supabase project with synthetic accounts and a mock email provider.

Local test commands are `npm test` and `node node_modules/typescript/bin/tsc --noEmit --incremental false`. The browser and HTTP smoke fixtures expect the dev server on `127.0.0.1:3182`, mock Supabase on `127.0.0.1:55443`, `NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3182` and the synthetic owner UUID in the fixture. Start the app with loopback configuration and email disabled before running `node tests/calendar-api.mjs` or `node tests/calendar-browser.mjs`. For the browser script set `CALENDAR_TEST_BROWSER` to an Edge or Chromium executable and `CALENDAR_TEST_SCREENSHOTS` to an output directory outside the checkout.
