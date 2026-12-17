# Architecture — {{PROJECT_NAME}}

> Add descriptions only based on the real AL source code and confirmed requirements. A folder name alone is no proof of a business module boundary.

## Architecture principles

- Extensions through AL extensions, existing published events and supported interfaces; no changes to standard app sources.
- Separate business rules as clearly as possible from display/UI triggers; consider codeunits for reusable operations.
- For publicly used APIs and events consider stable contracts, error reactions, permissions and upgradeability.
- Record data flows and side effects explicitly; for transactions/postings watch consistency, locking and repeatability.
- The actual folder structure is respected. AL Guidelines prefers feature folders for new architecture; the AL Agentura standard profile can use object folders. A change requires a **separate, approved migration task**.

## Inventory

| Area | AL objects / files | Responsibility | Events / dependencies | Evidence |
| --- | --- | --- | --- | --- |
| Setup / configuration | To be checked | To be checked | To be checked | To be checked |
| Master data | To be checked | To be checked | To be checked | To be checked |
| Business modules | To be checked | To be checked | To be checked | To be checked |
| External APIs / integrations | To be checked | To be checked | To be checked | To be checked |
| Jobs / background processes | To be checked | To be checked | To be checked | To be checked |

## Data flow template (for real modules)

1. **Trigger:** UI action / API / event / job queue? To be checked.
2. **Input data and validation:** affected tables and permissions? To be checked.
3. **Processing:** responsible codeunit/procedure? To be checked.
4. **Write operation / transaction:** records involved, error and retry logic? To be checked.
5. **Result / telemetry:** status, user feedback and data-sparing diagnostics? To be checked.

## Record an architecture decision

- Date / ticket ID / status.
- Context and alternatives (including existing AL patterns).
- Chosen solution with effects on events, extensibility, permissions, migration, testability and performance.
- Rollback/compatibility notes and open risks.

Reference: https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-events/
