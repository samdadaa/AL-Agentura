# Buchung, Datenintegrität, Upgrade-Fähigkeit

- **DU-01 [E]** Buchungen über Standard-Buchungsroutinen und Journale; keine direkten Inserts in Posten (Ledger Entries) oder gebuchte Belege.
- **DU-02 [P]** `Insert(true)`, `Modify(true)`, `Delete(true)` führen Trigger aus, ohne `true` nicht; bewusst wählen.
- **DU-03 [E]** `Validate` statt Direktzuweisung, wenn Folgefelder und Prüfungen greifen müssen; Reihenfolge der Validierungen beachten.
- **DU-04 [E]** Vor Änderungen gebuchte Zustände, offene Belege, Storno und Ausgleich berücksichtigen; Rundung über Währungseinstellungen.
- **DU-05 [P]** Veröffentlichte Objekte, Felder, Prozeduren und Events nicht brechend ändern: erst `ObsoleteState = Pending` mit Grund und Tag, später `Removed`.
- **DU-06 [P]** Datenmigration in Upgrade-Codeunits (`Subtype = Upgrade`), abgesichert mit Upgrade Tags; Install-Codeunits für Erstbefüllung; `DataTransfer` (ab Runtime 9.0) für große Mengen.
- **DU-07 [E]** Upgrade mit Bestandsdaten testen; Version in `app.json` erhöhen.

Quelle: <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-upgrading-extensions>
