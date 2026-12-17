# Posting, data integrity, upgradeability

- **DU-01 [E]** Post via standard posting routines and journals; no direct inserts into ledger entries or posted documents.
- **DU-02 [P]** `Insert(true)`, `Modify(true)`, `Delete(true)` run triggers, without `true` they do not; choose deliberately.
- **DU-03 [E]** `Validate` instead of direct assignment when dependent fields and checks must apply; mind the order of validations.
- **DU-04 [E]** Before changes consider posted states, open documents, reversal and application; rounding via currency settings.
- **DU-05 [P]** Do not change published objects, fields, procedures and events in a breaking way: first `ObsoleteState = Pending` with reason and tag, later `Removed`.
- **DU-06 [P]** Data migration in upgrade codeunits (`Subtype = Upgrade`), secured with upgrade tags; install codeunits for initial filling; `DataTransfer` (from runtime 9.0) for large volumes.
- **DU-07 [E]** Test upgrades with existing data; raise the version in `app.json`.

Source: <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-upgrading-extensions>
