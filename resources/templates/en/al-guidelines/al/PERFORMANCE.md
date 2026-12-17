# Performance and database access

## Reading
- **PF-01 [E]** `Get` for the primary key; `FindFirst`/`FindLast` for exactly one record; `FindSet` only to iterate; `IsEmpty` instead of `Count` or `Find` for existence checks.
- **PF-02 [E]** `SetRange` for fixed values, `SetFilter` with placeholders (`%1`) instead of string concatenation. Set filters before the access; `Reset` if old filters are possible.
- **PF-03 [E]** `SetCurrentKey` matching filters and sorting; add missing keys deliberately (also `SumIndexFields`), not in advance.
- **PF-04 [E]** Partial records with `SetLoadFields` (from runtime 6.0) on pure read paths, before `Get`/`Find`. Fields that are not loaded are fetched later; for records that are modified, renamed or copied it usually does not pay off.
- **PF-05 [E]** FlowFields with `CalcFields` only when needed; in loops `SetAutoCalcFields` or set-based (`CalcSums`, queries).

## Loops and volumes
- **PF-06 [E]** No `Get`/`Find`/`CalcFields`/`Modify` per loop iteration when `ModifyAll`, `DeleteAll`, `CalcSums`, a query or a cached `Dictionary` is enough.
- **PF-07 [P]** `ModifyAll`/`DeleteAll` run triggers only with `true`; event subscribers or triggers on the table can turn the bulk operation into single operations.
- **PF-08 [E]** Temporary records only if they really save accesses; consider memory use.
- **PF-09 [E]** `TextBuilder` instead of repeated text concatenation; `List`/`Dictionary` instead of helper tables.

## Locks and long runs
- **PF-10 [E]** Set read isolation deliberately (`ReadIsolation`, from runtime 11.0); `LockTable` only when read values must stay stable until writing.
- **PF-11 [E]** Always lock tables in the same order; keep transactions short; no user dialogs inside a write transaction.
- **PF-12 [E]** Process bulk data in resumable blocks (job queue, status per record).
- **PF-13 [E]** Measure optimisations with realistic data volumes (performance profiler, SQL statistics); claim no unproven gains.

Sources: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-performance/>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-partial-records>
