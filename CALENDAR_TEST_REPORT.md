# Calendar implementation and test report

**Release status.** Local implementation and synthetic verification are available for review. Production readiness is gated on real Supabase integration, external calendar compatibility, dependency review and recovery verification.

## Feature status

| Feature | Status | Coverage and limitations |
| --- | --- | --- |
| Private Studio tab and calendar views | Partially Implemented | Month, week, day, year and agenda are available, with date navigation and event search in the displayed range. Weekly rendering is a day-column agenda, without a timed drag grid. Browser smoke uses stubbed calendar responses. |
| Office holidays, office/personal events and weekly rules | Implemented and Verified | PostgreSQL tests cover dated and undetermined holidays, effective weekend rules and unique daily calculation. Tentative dates do not deduct committed balances. |
| WFH allowance, booking, edit and cancellation | Implemented and Verified | Verified Friday/Monday, month limit, year-boundary adjacency, cancellation, leave overlap and concurrent final-slot booking on isolated PostgreSQL. Historical corrections are recorded. |
| Annual leave | Implemented and Verified | Whole-day balances, opening consumption, no default entitlement, no carryover and cancellation. Isolated SQL tests cover allowance setup, overlap and charge restoration. |
| Vacation planner and WFH optimizer | Implemented and Verified | Unit tests verify ranking, separate remote work, tentative scenarios and boundary adjacency. Transactional booking revalidates the exact dates. Full UI booking flow still needs real Supabase verification. |
| Analytics and countdown | Implemented but Not Verified | Today, upcoming events and reminders, next closure, WFH and leave balances, monthly scheduled office/working/off days and year closure counts are available. Office attendance is calculated from bookings and holidays. |
| CSV and XLSX import | Implemented and Verified | Synthetic tests exercise CSV identity and explicit date formats, XLSX sheet selection and rejection of formulas and extreme dimensions, and PostgreSQL re-import identity. XLSX input is bounded and parsing is server-side. |
| ICS import | Partially Implemented | All-day and UTC-timed event round-trip works. Unsupported recurrence, floating times and named-zone timed entries get a preview error. |
| Private ICS export | Implemented but Not Verified | Test fixtures validate wire format, byte folding and Bengali content. Apple Calendar and Google Calendar live imports remain pending. |
| In-app reminders | Partially Implemented | Standalone and event-linked due times, holiday/WFH/leave presets, advance offsets, completion, dismissal and reopening. Automatic generation and relative rescheduling remain pending. |
| Email preferences, queue and delivery | Partially Implemented | SQL tests verify a lease, wrong-token rejection, backoff, stable retry identity and delivery history. Hosted scheduler and provider behavior remain unverified. |
| Owner-only data access | Partially Implemented | Synthetic role and owner checks plus local HTTP denials passed. Confirm the full Supabase MFA, origin, PostgREST and public-cache matrix in staging. |
| Employer holiday preview | Implemented and Verified | Prepared 18 rows in a private local CSV outside the Git checkout. Dates and titles were preserved and pending dates were left empty. No calendar records were imported. |
| Private deployment and recovery | Blocked | Requires approval for deployment and a verified staging environment for backups and recovery exercises. |

## Test boundaries

The SQL fixture used PostgreSQL 18 bound to loopback and a synthetic `auth.users` relation. It ran all eight new migrations from a clean database plus transaction, privilege and concurrency tests. This verifies the SQL and grants. It does not substitute for Supabase Auth, PostgREST or production configuration testing.

The browser smoke uses Edge with a synthetic session and a stubbed response, exercising navigation, an actual calendar controls render, arrow-key focus and a narrow dark-mode viewport. Browser artifacts are outside the checkout. No real email was sent.

| Check | Result |
| --- | --- |
| `npm test` | 48 passed, including 37 existing regression tests. |
| Isolated PostgreSQL | Eight migrations applied on a fresh database. SQL assertions and concurrent final-slot booking passed. |
| Browser | Edge smoke passed at desktop width and at 320 px and 375 px, with arrow-key focus and light/dark render captures. |
| Calendar API | The loopback Auth/REST fixture passed valid owner reads/writes, signed-out/bypass denial, AAL1 and wrong-owner rejection, write-origin checks, outage recovery, private cache headers and the public payload smoke. |
| Production build | Passed in 43.4 seconds using loopback configuration. Next reported 226 kB first-load JS for the public home page and 295 kB for Studio. The separate Calendar tab chunk is 42,680 bytes raw and 11,596 bytes gzip. No before/after performance comparison or production runtime latency measurement was run. |

## Dependency assessment

The XLSX server path adds pinned `read-excel-file` and `yauzl` with `@types/yauzl` for type checking. A lazy server import keeps workbook code outside the public portfolio bundle. `npm audit` reported ten advisories across existing dependency paths, including high-severity DOMPurify and PostCSS findings and a critical transitive cross-spawn advisory. Review and rerun the audit before production rollout. [read-excel-file](https://www.npmjs.com/package/read-excel-file) · [yauzl](https://github.com/thejoshwolfe/yauzl)
