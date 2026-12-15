# Übersetzungen, Captions, Tooltips

- **UI-01 [P]** `"features": ["TranslationFile"]` in `app.json`; XLIFF unter `Translations`, die generierte `.g.xlf` nicht von Hand pflegen.
- **UI-02 [E]** `Caption` für Objekte, Felder und Aktionen; `Label` mit `Comment` für Platzhalter; `Locked = true` für nicht zu übersetzende Werte.
- **UI-03 [E]** `ToolTip` und `ApplicationArea` für Felder und Aktionen (UICop/AppSourceCop fordern sie; ohne `ApplicationArea` bleibt das Element im Web-Client unsichtbar); Tooltips erklären Wirkung, nicht den Feldnamen.
- **UI-04 [E]** Standard-Seitentypen und Aktionsbereiche verwenden; wichtige Aktionen hervorheben (`Promoted`), Destruktives bestätigen (`ConfirmManagement`).
- **UI-05 [E]** `UsageCategory` setzen, damit Seiten und Berichte über die Suche auffindbar sind.

Quelle: <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-work-with-translation-files>
