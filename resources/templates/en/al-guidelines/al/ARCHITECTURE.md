# Object and module design

- **AR-01 [E]** Structure by business area/feature when planning anew; do not move an existing structure for that reason alone.
- **AR-02 [E]** Business rules in codeunits; pages display and delegate; tables secure consistency (`OnValidate`, `TableRelation`).
- **AR-03 [E]** Extend the standard instead of copying it: table/page/enum extension, events, interfaces.
- **AR-04 [E]** Before building your own, check whether Base App or System Application already offer it (number series, e-mail, Azure functions, retention, upgrade tags, No. Series, dimensions).
- **AR-05 [E]** Variants via enum + interface instead of `case` in many places; this keeps the extension extensible.
- **AR-06 [E]** Keep the public surface small: `Access = Internal` and `local` when no external caller is intended; what is published is a contract.
- **AR-07 [E]** Keep module dependencies directed and documented; no cycles; shared building blocks in a shared module only with real multiple use.
- **AR-08 [E]** Setup data in setup tables with a meaningful error text when not set up; no hard-coded accounts, numbers or company names.
- **AR-09 [E]** Record data flow, side effects and transaction boundaries per process in `docs/ARCHITECTURE.md`.
