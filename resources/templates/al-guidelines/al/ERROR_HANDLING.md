# Fehler, Transaktionen und Commit

## Fehler
- **ER-01 [E]** Meldungen als `Label` mit Platzhaltern, handlungsorientiert, ohne sensible Werte; `FieldError`/`TestField` für Feldprüfungen.
- **ER-02 [E]** `ErrorInfo` für Zusatzinformationen und Aktionen; mehrere Prüfungen sammeln mit `ErrorBehavior::Collect` (ab Runtime 8.0).
- **ER-03 [E]** Eingaben früh prüfen; Fehler nie ohne Protokoll oder Weitergabe verwerfen.
- **ER-04 [P]** `[TryFunction]` fängt Fehler ab, rollt aber keine Datenbankänderungen zurück; Schreiben darin vermeiden (serverseitig standardmäßig untersagt). Rückgabewert immer auswerten, `GetLastErrorText` protokollieren.
- **ER-05 [P]** `if Codeunit.Run(...) then` kapselt eine Teiltransaktion und ist nur ohne offene Schreibtransaktion zulässig.

## Transaktionen
- **ER-06 [P]** Ein Fehler rollt alle noch nicht festgeschriebenen Änderungen zurück; `Commit` macht sie dauerhaft.
- **ER-07 [E]** `Commit` nur an begründeten Grenzen (z. B. je verarbeitetem Block, vor `Codeunit.Run` mit Fehlerprotokoll); nie in Subscribern, Triggern oder mitten in Buchungen.
- **ER-08 [E]** Wiederholbarkeit sicherstellen: Verarbeitung darf bei erneutem Lauf nichts doppelt buchen (Status/Referenz prüfen).

Quellen: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-error-handling/>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-al-error-handling>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-handling-errors-using-try-methods>
