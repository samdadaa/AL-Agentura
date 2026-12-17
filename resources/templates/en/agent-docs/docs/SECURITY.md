# Security and permissions — {{PROJECT_NAME}}

## Principles

- An AL extension operates in Business Central in the context of users, roles, permission sets, tenant and environment configuration. Check effective permissions; do not derive rights from the expected role alone.
- Least privilege: read/write/execute rights only as far as needed. Check permission sets, object properties and tests for relevant actions.
- Process business and personal data only for a defined purpose; check export, debug/error texts and telemetry for data minimisation.
- No production data in tests or AI prompts; use anonymised/minimised test data if needed.

## Secrets and configuration

- No passwords, client secrets, tokens, connection keys or real tenant credentials in `AGENTS.md`, `TODO.md`, `.vscode/launch.json`, AL code or Git.
- Manage secrets in approved secure mechanisms; check concrete platform/API suitability and policies before use.
- Distinguish sandbox and production strictly. Never deployment, data migration, batch corrections or mass postings without an explicit request.

## Agent and supply chain security

- Coding agents must not install third-party scripts on their own, execute remote code, change repository settings or send sensitive content to external services.
- Check dependencies, third-party snippets and generated AL objects for license, API compatibility and possible data leaks before adopting them.
- Check Git diff and file list before approval; no unauthorised deletions/moves/branch switches.

## Security check plan for a ticket

- [ ] Affected data and user roles identified.
- [ ] Object and TableData permissions checked; no unnecessary extended permissions.
- [ ] Inputs validated, error messages without secrets.
- [ ] API access, webhooks, outbound HTTP and authentication assessed, if present.
- [ ] Sandbox/production limits and migration considered.
- [ ] Sensitive logs, tests and documentation checked.

## Project-specific information

| Topic | Approved decision | State |
| --- | --- | --- |
| Permission sets / roles | To be checked | Open |
| External interfaces | To be checked | Open |
| Secret management | To be checked | Open |
| Data classification | To be checked | Open |
| Tenant / company / environments | To be checked | Open |

AL context: https://alguidelines.dev/docs/agentic-coding/gettingstarted/setup/
