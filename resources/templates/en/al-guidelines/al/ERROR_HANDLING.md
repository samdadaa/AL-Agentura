# Errors, transactions and Commit

## Errors
- **ER-01 [E]** Messages as `Label` with placeholders, action-oriented, without sensitive values; `FieldError`/`TestField` for field checks.
- **ER-02 [E]** `ErrorInfo` for additional information and actions; collect several checks with `ErrorBehavior::Collect` (from runtime 8.0).
- **ER-03 [E]** Check inputs early; never discard errors without logging or passing them on.
- **ER-04 [P]** `[TryFunction]` catches errors but does not roll back database changes; avoid writing inside it (disallowed server-side by default). Always evaluate the return value, log `GetLastErrorText`.
- **ER-05 [P]** `if Codeunit.Run(...) then` encapsulates a sub-transaction and is only allowed without an open write transaction.

## Transactions
- **ER-06 [P]** An error rolls back all uncommitted changes; `Commit` makes them permanent.
- **ER-07 [E]** `Commit` only at justified boundaries (e.g. per processed block, before `Codeunit.Run` with error log); never in subscribers, triggers or in the middle of postings.
- **ER-08 [E]** Ensure repeatability: a rerun must not post anything twice (check status/reference).

Sources: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-error-handling/>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-al-error-handling>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-handling-errors-using-try-methods>
