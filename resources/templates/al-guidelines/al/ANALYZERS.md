# Analyzer, PTE und AppSource

- **AN-01 [E]** CodeCop und UICop für jedes Projekt aktiv; Warnungen beheben oder in der Ruleset-Datei begründet abstufen, nicht pauschal unterdrücken.
- **AN-02 [P]** PerTenantExtensionCop für Kundenerweiterungen (PTE), AppSourceCop für AppSource – nie beide gleichzeitig.
- **AN-03 [P]** PTE: Objekt-IDs 50000–99999. AppSource: von Microsoft zugewiesener Bereich, registriertes Prefix/Suffix, `AppSourceCop.json` (im App-Ordner neben `app.json`), Pflichtfelder in `app.json` (u. a. `brief`, `description`, `privacyStatement`, `EULA`, `help`, `logo`).
- **AN-04 [E]** AppSource verlangt Upgrade-Kompatibilität zur veröffentlichten Version; Baseline für AppSourceCop konfigurieren.
- **AN-05 [K]** Analyzer-Ergebnisse gelten nur, wenn der Lauf wirklich stattfand (Harness-Gate `al-analyzers-…` oder AL-Ausgabe in VS Code).

Quelle: <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-using-code-analysis-tool>
