# Project Intelligence – Implementation TODO

Branch `feature/project-intelligence-mcp` (Basis `0dc5f90`, inkl. Agent Dispatch). Kein Commit, Push, Merge oder Veröffentlichung ohne Auftrag.
`[x]` = umgesetzt und geprüft, `[ ]` = offen oder pausiert. Jede Zeile trägt ihren Status.

## Handover

- **Auftrag (2026-12-17, Fortsetzung):** Abschnitt „Fortsetzung“ am Ende; Priorität Instructions → Kontext → Gates → AL-Sprachdienste → Lightweight → MCP.
- **Zuletzt abgeschlossen:** CE-011–013, QG-001–003 (199 Unit-Tests, `npm run verify` bestanden).
- **PI-025/026 umgesetzt:** `analysis/standardObjects.ts` + `core/context/standard.ts`. Echter Sprachdienst (synthetisches Projekt): 1. Versuch 5-s-Grenze, nach 9 s 4/4 Objekte bestätigt, Wiederholung 1 ms; über `.code-workspace` (Ordner `App`) 0,2 s.
- **Grenze:** Liegt die App in einem Unterordner, der nicht selbst Workspace-Ordner ist, lädt der Sprachdienst sie nicht; das Paket meldet dann „nicht bestätigt“.
- **PI-027:** kein eigener MCP-Server (ADR 0012, Ergänzung 2026-12-17).
- **PI-028:** Szenarien in `tests/context-providers.test.cjs` (Provider fehlt/scheitert, Symbole fehlen, mehrere AL-Projekte; mit Attrappen, kein Nachweis echter Integration). `CI=1 npm run verify` (aktuelles VS Code, macOS): Exit 0, 204/204. Keine Projekt-, MCP- oder Indexdateien geschrieben.
- **Status:** Zur Prüfung. Alles seit `f70a494` ist nicht committet.
- **Nicht geprüft:** VS Code 1.90.2, Windows, echter Agentenlauf mit dem neuen Paket, Standardobjekt-Bestätigung an einem echten Projekt.
- **Offen:** CE-010 (Agentenlauf, nur mit Freigabe).
- **Git:** CE- und Folgeänderungen nicht committet (kein Auftrag); letzter Commit `f70a494`.
- **Zuletzt erfolgreich:** `CI=1 npm run verify` (Exit 0, 193 Unit-Tests) vor Beginn der Fortsetzung.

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

## Provider des laufenden AL-Sprachservers (AL 18.1, synthetisches Projekt)

| Funktion | 15 Dateien | 400 Dateien | Befund |
|---|---|---|---|
| Server bereit nach Aktivierung | 6,0 s | 3,6 s | |
| Document Symbols | 1 ms | 2 ms | Objekt, Prozeduren mit Signatur; Attribute (z. B. EventSubscriber) nicht sichtbar |
| Workspace Symbols, erste / weitere | 3,1 s / <0,5 s | 3,3 s / <0,5 s | enthält Base App; bei 100 Treffern gekappt |
| Definition (Projekt / Base App) | 3 / 250 ms | 4 / 244 ms | Base App als `al-preview` |
| References | 6–39 ms | 7–86 ms | einschließlich Event-Subscriber |
| Hover | 206 ms | 197 ms | mit Feldbeschreibung |
| Diagnostics offene / ungeöffnete Datei | 1,3 / 1,5 s | 1,3 / 4,5 s | beide gemeldet |
| Symbole aller Dateien | 62 ms | 2,0 s | |
| Arbeitsspeicher des Servers | 882 MB | 867 MB | läuft ohnehin |

Nicht geprüft: mehrere Apps im Workspace, fehlende Symbolpakete, Drittanbieter-Apps.

Der gespeicherte Stand „22–106 ms“ ist nur ein Datei-/Objektindex: `app.json`-Metadaten, Objekttyp/ID/Name/Zeile, ControlAddIn-Ressourcen, Modulordner, Testdateien, Dokumentliste, doppelte IDs. Keine Prozeduren, Events, Subscriber, Referenzen oder Modulabhängigkeiten; diese liefert bei Bedarf der Sprachserver.

## Messmethoden (Skripte nur im Scratchpad, ggf. neu anzulegen)

- Provider: isoliertes VS-Code-Profil mit AL- und .NET-Runtime-Extension, `dotnetAcquisitionExtension.existingDotnetPath`, Telemetrie aus, synthetisches Projekt plus Microsoft-Symbolpakete.
- Implementierung: synthetisches Projekt mit erzeugten Agentura-Dokumenten, `TODO.md` mit 30 erledigten Tickets und T-031 (Rabattfeld); Prüfung mit `altool compile` und fünf Kriterien. Ausgangsstand: kompiliert, 1/5.
- Abgebrochene Läufe (kein Vergleich möglich): Claude A 5/5, Claude B 5/5, Codex A 1/5 („blockiert“).

## Aufgaben

`[x]` = erledigt und geprüft · `[ ]` = offen · „Pausiert“ = wird nach der Instruction-/Kontextoptimierung neu bewertet, nicht verworfen.

- [x] PI-001 Architektur analysiert. Wiederverwendet: `indexProject`, `buildContextPackage` (`reference`), `agentPackage`, `handOver`, Adapter, Gates.
- [x] PI-002 AL-Sprachdienste praktisch gemessen (Tabelle oben).
- [x] PI-003 AL MCP gestartet und gemessen; AL LSP nur Hilfe/Optionen (kein Konsument).
- [x] PI-004 Proof of Concept A/B/C mit Codex-Analyseläufen; vorläufiges Ergebnis in ADR 0012.
- [ ] PI-005 Speicherarchitektur – Pausiert. Bisheriger Befund: Neuaufbau 22–106 ms, Speicher bringt nichts.
- [ ] PI-006 Inkrementelle Indexierung – Pausiert. Befund wie PI-005.
- [ ] PI-007 Freshness Management – Pausiert. Ohne gespeicherte Daten derzeit nicht nötig.
- [ ] PI-008 Git-/Workspace-Isolation – Pausiert. Derzeit entstehen keine Dateien.
- [ ] PI-009 Cache Lifecycle – Pausiert. Derzeit kein Cache.
- [ ] PI-010 Agentura MCP – Pausiert. Bisher kein belastbarer Vorteil.
- [ ] PI-011 Microsoft-AL-Werkzeuge – Pausiert. Copilot-Hinweis nur per Unit-Test geprüft.
- [ ] PI-012 Instructions-Adapter – Pausiert; im neuen Auftrag zu bewerten.
- [x] PI-013 Kontextpaket: nur ticketbezogene Einstiege, jeder Pfad einmal; Ticket, Regeln, Gates vollständig.
- [x] PI-014 Dispatch erweitert; Host-Test `dispatch.cjs` bestanden.
- [ ] PI-015 Panel – Pausiert.
- [x] PI-016 Sicherheit: keine neue Schnittstelle, kein Schreibzugriff, keine neue Datenübertragung; nur Pfade und Objektnamen aus dem Projektordner.
- [ ] PI-017 Agent-Kompatibilität – Pausiert. Codex und Claude Code nur per Kommandozeile, nicht über den Dispatch-Knopf; Copilot offen.
- [ ] PI-018 Benchmarks – Pausiert. Analyseläufe fertig (Ziele nicht erreicht), Implementierungsvergleich abgebrochen.
- [x] PI-019 Git: es werden keine Dateien geschrieben; Host-Test belegt unveränderte Ticketdatei.
- [ ] PI-020 Cache-/Langzeittests – Pausiert.
- [x] PI-021 `CI=1 npm run verify` für diesen Stand bestanden.
- [ ] PI-022 Dokumentation und Abnahme – Pausiert; Abnahme offen.
- [x] PI-023 Aufrufer und Subscriber der Einstiegsobjekte aus dem laufenden AL-Sprachserver (`analysis/relatedFiles.ts`, max. 8 Objekte, 4 s). Echter Server: Subscriber, Test und Seite gefunden, warm 0,3 s.
- [ ] PI-024 Ticketzeile und „bereits geladen“ im Prompt, schlankere Pflichtlektüre im Template – umgesetzt und per Tests geprüft, **Wirkung nicht gemessen**. Pausiert; geht im neuen Auftrag auf.

## Offene Fragen

Keine.

## Adaptive Context Engineering & Instruction Optimization

Regressionsbeispiel: ein reales Projekt, Ticket AL-004 (nur gelesen). Ursachen:
manuelles Paket bettet alle Dokumente ein; Standard-Checklisten lösen Themenregeln aus; leere erzeugte Dokumente werden mitgegeben;
Gates doppelt; AGENTS.md verlangt je Sitzung `AGENT_START.md` und damit erneut alles; keine Einstiegspunkte bei deutschen Begriffen.

- [x] CE-001 Ausgangswert messen. Akzeptanz: Zeichen und Dokumentzahl vorher/nachher.
- [x] CE-002 Themenauswahl ohne Standard-Checklisten; Belege/Übernahme erkennen. Akzeptanz: keine sicherheitsrelevante Regel entfällt bei passendem Anforderungstext.
- [x] CE-003 Ticket verdichten. Akzeptanz: jede offene Zeile wörtlich; Erledigtes einmal kurz.
- [x] CE-004 Leere erzeugte Dokumente weglassen. Akzeptanz: von Hand geänderte bleiben immer.
- [x] CE-005 Gates einmal, aufgabenbezogen. Akzeptanz: keine Pflichtprüfung als entfallen oder bestanden dargestellt.
- [x] CE-006 Deutsche Begriffe → BC-Standardobjekte; Widerspruch „abgehakt, aber nicht im Code“ und Status „Blocked“ melden. Akzeptanz: nichts erfunden, Ungeprüftes gekennzeichnet.
- [x] CE-007 Manuelles Paket verweist statt einzubetten.
- [x] CE-008 AGENTS.md-Template (inkl. PI-024): Initialisierung nur auf Auftrag, Kontextpaket ersetzt Pflichtlektüre. Bestehende Projekte unverändert.
- [x] CE-009 `npm run verify`, Regressionstest, Dokumentation.
- [ ] CE-010 Kleiner Implementierungsvergleich am synthetischen Projekt – braucht Freigabe (Agentenkontingent).

### Ergebnis am Beispiel AL-004

| | vorher (Stand `0dc5f90`) | nachher |
|---|---|---|
| Manuelles Paket, Zeichen | 25.636 | 2.980 |
| Manuelles Paket, eingebettete / genannte Dokumente | 13 eingebettet | 8 genannt |
| Dispatch-Prompt, Zeichen | 4.266 | 3.409 |
| Dispatch, zu lesende Dokumente | 12 | 7 |
| Einstiegspunkte | keine | Item Card, Item, Sales Header, Sales Line (ungeprüft gekennzeichnet) |

Offene Anforderungen, Tests und Abnahmepunkte stehen wörtlich im Paket. Gemeldet werden zusätzlich: Status „Blocked“ und „abgehakt, aber keine Erweiterung von Item im Projekt“.

Verworfen: Workspace-Symbolsuche zum Auffinden von Standardobjekten – `Item`, `Sales Line` werden nicht gefunden (Treffer bei 100 gekappt).
Grenzen: Das Glossar deckt nur häufige Begriffe ab. Die genannten Dokumente muss der Agent weiterhin lesen. Bestehende AGENTS.md-Dateien ändern sich nicht; für unveränderte erzeugte Dateien bietet „Kontextstand prüfen“ die Aktualisierung an.

## Fortsetzung (Auftrag 2): Aufgaben und Akzeptanzkriterien

- [x] CE-011 (Auftrag CE-001) Regeln abgestuft wählen: Pflicht nur bei eindeutigem Auslöser, sonst „bei Bedarf“ mit Bedingung. Akzeptanz: AL-004 höchstens 3 Pflichtdokumente außer AGENTS.md; Sicherheit/Buchung bleiben Pflicht bei Auslöser.
- [x] CE-012 (CE-002) Widerspruch zwischen AGENTS.md und Paket erkennen. Akzeptanz: nie stillschweigendes Überstimmen; Konflikt wird gemeldet.
- [x] CE-013 (CE-003) Abhängigkeiten mit Status, alte Testhäkchen, TODO.md nicht ganz lesen. Akzeptanz: nur eine Kurzzeile je Abhängigkeit.
- [x] QG-001 Anwendbarkeit im vorhandenen Harness (`not_applicable`). Akzeptanz: nur Gates mit Regel; nie `pass` ohne Ausführung.
- [x] QG-002 Bewertung anhand der echten Änderungen (`--since`). Akzeptanz: ohne Angabe oder bei Zweifel alles anwendbar.
- [x] QG-003 Alte Konfigurationen und alte Harness-Dateien verhalten sich unverändert.
- [x] PI-025 (PI-001) Standardobjekte über den laufenden Sprachserver bestätigen. Akzeptanz: am echten Server belegt, ohne Projektdateien zu schreiben.
- [x] PI-026 (PI-002, PI-003) Lightweight Project Intelligence bewerten; bestätigt/abgeleitet/offen im Paket trennen.
- [x] PI-027 (PI-004, PI-008) MCP neu bewerten und Architekturentscheidung dokumentieren.
- [x] PI-028 (PI-005–007) Git/Ressourcen, Integration, Regressionstests je Szenario.

