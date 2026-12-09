# Calendar security review

## Architecture

The non-exposed `calendar_private` schema holds owner-scoped data. Calendar tables enable RLS and revoke browser-role privileges. Exposed RPCs use fixed signatures, invoker rights, an empty search path and service-role-only execution. Studio handlers derive owner identity from the verified Supabase user and an AAL2 JWT with a matching subject. Mutation requests also require an accepted origin. Calendar responses use `Cache-Control: private, no-store`.

The scheduler accepts POST on one route using a separate timing-safe bearer check. Its server-side enable flag, verified owner address and database opt-in control delivery. Messages contain a generic subject and a private Studio link. Queue history records attempts and outcomes. No sender payloads, titles, email addresses or schedule notes are logged by the worker.

## Verification and remaining work

Tested PostgreSQL service-role commands against synthetic identities. Schema usage and RPC execution were denied to browser roles in the SQL fixture. Local HTTP checks returned 401 and private/no-store headers for signed-out requests and the development bypass cookie. The synthetic Auth/REST fixture also exercised valid AAL2, wrong owner, AAL1, incorrect write origin and database-outage handling.

Staging still needs real Supabase AAL1/AAL2, wrong owner, origin-denial, browser-role REST/RPC, generic CRUD and backup isolation, anonymous public payload inspection, and authenticated sign-out/back-navigation verification. The Chromium UI fixture intercepts Calendar requests and verifies rendering only. Production readiness depends on those checks and on keeping the new schema outside Supabase API schema exposure.

An owner-initiated ICS export creates an external copy. Verify a private destination before selecting notes, WFH or leave. The employer import preview is stored outside the Git checkout. Only synthetic data is included in tests.
