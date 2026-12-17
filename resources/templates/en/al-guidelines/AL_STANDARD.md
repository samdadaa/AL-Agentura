# AL development standard (AL Agentura, rule version 1.1)

Binding before any work on AL code. Complete offline; the links serve for verification.

## Levels
- **[P] Platform:** enforced or defined by the compiler or by Business Central itself (language, runtime behaviour, `app.json` schema). Analyzer rules and marketplace requirements are [E] unless the compiler rejects them.
- **[E] Recommendation:** community/Microsoft practice (among others AL Guidelines); justify deviations.
- **[K] Convention:** a decision of this project; it is in `docs/CONVENTIONS.md` (in the project root) and takes precedence over [E].

Check version notes ("from runtime x") against `runtime` in `app.json`. Do not use language features that are not available.

## Core rules (always)
- **K-01 [E]** Read what exists first: `app.json`, affected objects, events, tests, existing patterns. Existing convention beats recommendation.
- **K-02 [P]** Standard objects cannot be changed; extensions go through table/page extensions, events and published extension points. *Recommendation:* reuse BC standard processes (posting, number series, dimensions, approvals) instead of rebuilding them.
- **K-03 [P]** Object and field IDs only from `idRanges`; object names at most 30 characters including prefix/suffix.
- **K-04 [E]** Filter before every data access; no database access in loops when a set-based solution is possible.
- **K-05 [E]** Business logic in codeunits, not in page triggers; change fields with `Validate` when trigger logic must apply.
- **K-06 [E]** No `Commit` without a justified transaction boundary; never swallow errors silently.
- **K-07 [E]** New tables get permission sets and `DataClassification` (analyzers and AppSource check this, the compiler does not enforce it); never bypass permissions.
- **K-08 [E]** Visible texts as translatable `Label`/`Caption`/`ToolTip`; no secrets in code.
- **K-09 [K]** Report compiler, analyzers and tests as passed only if they were executed.
- **K-10 [E]** Only the change requested in the ticket; no mass refactoring, no invented business logic.

## Topics (read before working on the topic)
| Topic | File |
|---|---|
| Style and naming | [CODE_STYLE.md](al/CODE_STYLE.md) |
| Object and module design, BC standard | [ARCHITECTURE.md](al/ARCHITECTURE.md) |
| Performance and database access | [PERFORMANCE.md](al/PERFORMANCE.md) |
| Events and subscribers | [EVENTS.md](al/EVENTS.md) |
| Errors, transactions, Commit | [ERROR_HANDLING.md](al/ERROR_HANDLING.md) |
| Tests | [TESTING.md](al/TESTING.md) |
| Security, permissions, tenants | [SECURITY.md](al/SECURITY.md) |
| Posting, data integrity, upgrade | [DATA_UPGRADE.md](al/DATA_UPGRADE.md) |
| Translations, captions, tooltips | [UI_TEXT.md](al/UI_TEXT.md) |
| Analyzers, PTE and AppSource | [ANALYZERS.md](al/ANALYZERS.md) |
| APIs and integrations | [INTEGRATION.md](al/INTEGRATION.md) |

## Sources and origin
Independently worded rules, no copy of external texts. Orientation: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-choosing-runtime>. Compiled: 2026-12. Check version-dependent details in the documentation of the target version before use.
