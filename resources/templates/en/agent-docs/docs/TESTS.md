# Test strategy and evidence — {{PROJECT_NAME}}

## Rule for coding agents

Report no tests, compiler runs or sandbox effects as successful when they were not really executed. **Create new test codeunits when the ticket asks for them or the change makes them necessary**; apply existing tests and manual check steps where possible. The test level depends on risk and change.

## Test levels

| Level | Content | What counts as evidence |
| --- | --- | --- |
| Code review | ID ranges, naming, dependencies, events, permissions | Affected files, concrete findings |
| Compile / analyzer | AL Language, correct symbols/BC version, analyzers configured in the project | Actual command/IDE action and result |
| Unit/integration tests | AL test codeunits, setup, error paths, permissions | Test ID, environment, result |
| Business check | Current/target behaviour including special cases | Inputs, steps, expected and observed results |
| Regression / load | Previous behaviour, bulk processing, locking | Realistic data volumes, timing, comparison and limitations |

## App/test project structure

With **AL-Go** and separate projects:
- `App/` for application code, `Test/` for test objects, each with its own `app.json`.
- `Test` references `App`, not the other way round.
- Structure test folders along business features, shared test helpers separately.
- Do not create a test project or restructure an existing one without a request.

In a **single AL project** a separate test app is optional and depends on the existing architecture. Do not assume AL-Go automatically.

## Test record for a ticket

| Field | Entry |
| --- | --- |
| Ticket / change | To be checked |
| Tested AL objects | To be checked |
| BC version / runtime | To be checked |
| Environment, non-sensitive name only | To be checked |
| Test data, anonymised | To be checked |
| Executed on / by | To be checked |
| Build/analyzer | Not executed |
| Automated tests | Not executed |
| Manual scenarios | Not executed |
| Result and errors | To be checked |
| Open risks / regressions | To be checked |

## Minimum cases for business changes

- Happy path, empty/invalid input, missing permission, repeated execution (double processing), partial failure, date/rounding limits, existing data; bulk data only if relevant.
- For postings additionally posted/unposted documents, application, reversal, VAT, dimension values, error abort and recovery, as far as it applies in business terms.
- For events additionally subscriber combinations and extensibility; for APIs error responses, idempotent repetition and authentication.

Source: https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-testing/
