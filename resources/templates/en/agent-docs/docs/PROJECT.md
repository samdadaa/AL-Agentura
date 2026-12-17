# Project profile — {{PROJECT_NAME}}

## What is proven

- **Project name (setup value):** {{PROJECT_NAME}}
- **Platform:** AL / Microsoft Dynamics 365 Business Central.
- **Source for technical app details:** `app.json`, if present. The values below were not automatically interpreted as real facts.
- **Purpose / business product:** To be checked.
- **Target group and tenant operation:** To be checked.
- **BC target version / cloud or on-prem:** To be checked; cannot be derived reliably from the runtime alone.
- **Publisher / app ID / version:** Verify from `app.json`.
- **Dependencies and third-party extensions:** Verify from `app.json` and symbols.
- **Object ID ranges and prefix/suffix:** Check in `app.json` and `docs/CONVENTIONS.md`.

## Business requirements (fill in after user approval)

| Topic | Confirmed behaviour | Evidence / decision maker | Status |
| --- | --- | --- | --- |
| Core processes | To be checked | To be checked | Open |
| Data model | To be checked | To be checked | Open |
| Interfaces | To be checked | To be checked | Open |
| User roles | To be checked | To be checked | Open |
| Automation / jobs | To be checked | To be checked | Open |

## Definition of done for changes

1. The ticket defines expected behaviour and acceptance cases.
2. AL code and existing structure checked; no inconsistent IDs or names.
3. Permissions, events, error cases, performance and data changes assessed.
4. Actual tests with results documented in the ticket.
5. The user has accepted.

## Open questions

- [ ] Which business processes must the app cover?
- [ ] Which Business Central version, runtime and deployment environment are approved?
- [ ] Which further apps/interfaces are strictly required?
- [ ] Which modules are actually implemented in the code?

Reference: https://alguidelines.dev/docs/agentic-coding/gettingstarted/setup/
