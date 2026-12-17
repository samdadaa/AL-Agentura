# Project Intelligence – Implementation TODO

Branch `feature/project-intelligence-mcp` (Basis `0dc5f90`, inkl. Agent Dispatch). Kein Commit, Push, Merge oder Veröffentlichung ohne Auftrag.
`[x]` = umgesetzt und geprüft, `[ ]` = offen. Jede Zeile trägt ihren Status.

## Handover

- **Zuletzt abgeschlossen:** PI-004 (Entscheidung), PI-013, PI-014, PI-018, PI-021.
- **In Arbeit:** nichts.
- **Stand:** Keine Speicher-, MCP-, Instructions- oder Panel-Schicht (ADR 0012, vorgeschlagen). Kontextpaket gekürzt.
- **Geänderte Dateien:** `src/core/context/{package,relevance}.ts`, `src/core/agents/dispatch.ts`, `src/commands/tickets.ts`, `tests/relevance.test.cjs`, ADR 0012, `docs/modules/AgentDispatch.md`, `CHANGELOG.md`, `.vscodeignore`. Nicht committet.
- **Fehler/Blockaden:** keine.
- **Zuletzt erfolgreich:** `CI=1 npm run verify` mit aktuellem VS Code auf macOS (Exit 0). VS Code 1.90.2 und Windows für diesen Stand nicht ausgeführt.
- **Noch nicht validiert:** Copilot-Hinweis auf die AL-Werkzeuge (kein echter Copilot-Lauf); Verbrauch bei echter Implementierung (nur Analyse gemessen); Claude Code nicht gemessen.
- **Nächster Schritt:** Nutzer entscheidet über ADR 0012; danach Commit und ein echter Dispatch je Agent.

## Messungen (2026-12-17, macOS arm64, AL-Extension 18.1.2842859)

| Gegenstand | Ergebnis |
|---|---|
| Heutiger Index (`buildProjectIndex`), Lesen + Parsen, 59–366 AL-Dateien | 22–106 ms |
| Heutiger Dispatch-Prompt, Startwerk (Median-Ticket AL-040) | 18.394 Zeichen, davon Objekt- und Pfadliste 15.652 |
| Dieselben Listen, BC Scenario Factory | 15.789 von 25.669 Zeichen |
| AL MCP (`altool launchmcpserver`): Start | ca. 0,5 s |
| AL MCP: Tool-Definitionen (16 Tools) | 37.203 Zeichen |
| AL MCP: erste / weitere Symbolsuche | 4–10 s / < 1 s |
| AL MCP: Arbeitsspeicher nach Suche | 1,3 GB je Prozess |

Messskripte: nur im Sitzungs-Scratchpad, nicht im Repository.

## Befunde zu den Microsoft-Schnittstellen

- AL 18.1 liefert `altool` mit `launchmcpserver`, `launchlspserver` und `graph`; benötigt .NET 10 (hier nur über die VS-Code-.NET-Runtime-Extension vorhanden, systemweit .NET 8). Die Microsoft-Doku nennt noch .NET 8.
- AL MCP: `al_symbolsearch`, `al_symbolrelations` (Argumente unter `parameters`), `al_compile`, `al_getdiagnostics`, `al_getpackagedependencies` u. a. Telemetrie steht standardmäßig auf `all`.
- Die AL-Extension stellt Copilot Language-Model-Tools bereit (`al_symbolsearch`, `al_symbolrelations`, `al_getdiagnostics`, `al_build` …). Sie nutzen den laufenden Sprachserver; kein zweiter Prozess.

## Aufgaben

`[x]` = erledigt und geprüft · `[ ]` = offen · „Verworfen“ = nach §22 bewusst nicht gebaut, bleibt ohne Haken.

- [x] PI-001 Architektur analysiert. Wiederverwendet: `indexProject`, `buildContextPackage` (`reference`), `agentPackage`, `handOver`, Adapter, Gates.
- [x] PI-002 AL-Sprachdienste: Werkzeuge und Voraussetzungen ermittelt. Einschränkung: VS-Code-Provider nicht gegen echtes AL gemessen.
- [x] PI-003 AL MCP gestartet und gemessen; AL LSP nur Hilfe/Optionen (kein Konsument).
- [x] PI-004 Proof of Concept A/B/C mit echten Codex-Läufen; Ergebnis in ADR 0012.
- [ ] PI-005 Speicherarchitektur – Verworfen (Neuaufbau 22–106 ms).
- [ ] PI-006 Inkrementelle Indexierung – Verworfen (vollständiger Neuaufbau je Übergabe).
- [ ] PI-007 Freshness Management – Verworfen (nichts wird gespeichert, also nichts veraltet).
- [ ] PI-008 Git-/Workspace-Isolation – Verworfen (es entstehen keine Dateien).
- [ ] PI-009 Cache Lifecycle – Verworfen (kein Cache).
- [ ] PI-010 Agentura MCP – Verworfen (kein belastbarer Vorteil gegenüber B).
- [ ] PI-011 Microsoft-AL-Werkzeuge – Hinweis für Copilot umgesetzt und per Unit-Test geprüft; praktischer Copilot-Lauf offen. Kein MCP-Start für Codex/Claude.
- [ ] PI-012 Instructions-Adapter – Verworfen (ohne eigene Werkzeuge nichts zu beschreiben; Arbeitsweise steht im Prompt).
- [x] PI-013 Kontextpaket: nur ticketbezogene Einstiege, jeder Pfad einmal, Ticket/Regeln/Gates unverändert vollständig. Tests in `tests/relevance.test.cjs`, `context.test.cjs`.
- [x] PI-014 Dispatch erweitert (Werkzeughinweis); Host-Test `dispatch.cjs` bestanden.
- [ ] PI-015 Panel – Verworfen (kein Indexstatus, der angezeigt werden müsste).
- [x] PI-016 Sicherheit: keine neue Schnittstelle, kein neuer Schreibzugriff, keine neue Datenübertragung; Liste enthält nur Pfade und Objektnamen.
- [ ] PI-017 Agent-Kompatibilität – nur Codex praktisch (CLI `codex exec`, nicht über den Dispatch-Knopf). Copilot und Claude offen.
- [x] PI-018 Benchmarks durchgeführt. Zielwerte **nicht** erreicht (ADR 0012).
- [x] PI-019 Git: Project Intelligence schreibt keine Dateien; Host-Test belegt unveränderte Ticketdatei. Eigene Clone-/Worktree-Szenarien entfallen mit PI-008.
- [ ] PI-020 Cache-/Langzeittests – Verworfen (kein Cache).
- [x] PI-021 `CI=1 npm run verify`: 186 Unit-Tests, Audit, Host-Suiten, VSIX- und Release-Prüfung bestanden.
- [ ] PI-022 Dokumentation erstellt (ADR 0012, Modul, Changelog); Abnahme durch den Nutzer offen.

## Test des Ergebnisses von Hand

1. Extension mit F5 starten, ein AL-Projekt öffnen.
2. Ticketverwaltung → ein Ticket wählen → „An Agent senden“ → Claude Code (wird nur vorausgefüllt).
3. Im Prompt prüfen: Tickettext vollständig, Abschnitt „Einstiegspunkte“ passt zum Ticket.

## Offene Fragen

Soll trotz fehlendem Messvorteil eine der verworfenen Schichten gebaut werden?
