# Project Intelligence – Implementation TODO

Branch `feature/project-intelligence-mcp` (Basis `0dc5f90`, inkl. Agent Dispatch). Kein Commit, Push, Merge oder Veröffentlichung ohne Auftrag.
`[x]` = umgesetzt und geprüft, `[ ]` = offen oder pausiert. Jede Zeile trägt ihren Status.

## Handover

- **Aktueller Stand (2026-12-17):** Release-Vorbereitung 2.2.0 abgeschlossen (letzter Abschnitt). Entwicklung beendet, keine neuen Funktionen.
- **Git:** Branch `feature/project-intelligence-mcp`; letzter Commit `4175730`. Aufträge danach (Löschen/Status, 6, 7, Release) sind nicht committet; Commit, Merge und Veröffentlichung macht der Nutzer.
- **Zuletzt erfolgreich:** `npm run verify` mit VS Code 1.147.0 und 1.90.2, je 244/244.
- **Offen:** Benutzerabnahme; Windows/Linux; CE-010 und die pausierten PI-Punkte (nicht Teil von 2.2.0).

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


## Stabilisierung & Release-Readiness (Auftrag 3, 2026-12-17)

- [x] ST-001 Validierten Stand lokal committen (kein Push/Merge)
- [x] ST-002 `al-preview` absichern: Alternative prüfen, kapseln, Ausfälle erkennen
- [x] ST-003 AL-Projekterkennung (Unterordner, Multi-Root, mehrere Apps), transparenter Fallback
- [x] ST-004 Sprachdienst bedarfsgerecht initialisieren, nie blockierend
- [x] ST-005 Adaptive Gates: nichts Erforderliches überspringen
- [x] ST-006 Alte AGENTS.md/CLAUDE.md: sichere, ausdrückliche Aktualisierung prüfen
- [x] ST-007 Mindest-/aktuelle VS-Code-Version, Ausfallfälle, Agent Dispatch
- [x] ST-008 Ressourcen und Git-Sicherheit bestätigen
- [x] ST-009 `npm run verify`, VSIX, Abschlussdokumentation

### Ergebnis (2026-12-17) – Zur Prüfung

**Behoben**
- `al-preview` und Nummernliste ersetzt durch `al_symbolsearch` über `vscode.lm.invokeTool` (ADR 0012).
- Nicht unterstützte Ordnerstruktur, fehlende Extension/Werkzeuge/Symbole und Zeitüberschreitung werden im Paket mit Grund genannt; die Übergabe läuft immer.
- Kein Öffnen einer AL-Datei nötig; die Indizierung beginnt beim Öffnen der Ticketverwaltung.
- Gates: Ressourcen, `app.json` und entfernte Rechte/Usercontrols überspringen keine Prüfung mehr; geändertes `run.mjs` lässt alle Gates gelten.
- Alte Instructions: „Kontextstand prüfen“ ersetzt nur unverändert erzeugte Dateien nach Auswahl; eigene und bearbeitete bleiben. `CLAUDE.md` enthält nur `@AGENTS.md`.

**Verbleibende Grenzen und Risiken**
- App in einem Unterordner, der nicht selbst Workspace-Ordner ist: keine Bestätigung (Abhilfe: `.code-workspace` oder App-Ordner zum Workspace hinzufügen; Agentura ändert nichts).
- Direkt nach dem Start kann die erste Übergabe vor der Indizierung liegen: Fallback.
- Werkzeugname und Antwortformat gehören Microsoft; bei Änderung entfällt nur die Bestätigung.
- Events werden am Namensmuster erkannt; verglichen wird nur mit Objekten aus dem deutschen/englischen Glossar.

**Geprüft (macOS arm64)**
- `npm run verify` mit VS Code 1.147 und 1.90.2: Exit 0, 208/208 Unit-Tests, Host, Restricted Mode, VSIX-Inhalt, installierte VSIX, Release-Check.
- Echte AL-Extension 18.1 an synthetischen Projekten: Einzelordner und `.code-workspace` bestätigt (4/4 Objekte, 3 Events), Unterordner und fehlende Symbolpakete mit Fallback, vollständiges Ticketpaket.
- Mehrere Apps, inkompatible Antworten, Zeitlimit, fehlende Extension: nur mit Attrappen.

**Nicht geprüft:** Windows, Linux, VS Code 1.90 zusammen mit einer AL-Extension, Multi-Root mit Haupt- und Test-App am echten Dienst, echter Agentenlauf (CE-010), echtes Kundenprojekt.

**Ressourcen und Git:** kein eigener MCP-Server, keine Indexdatenbank, kein zusätzlicher Prozess, keine Projektdateien, kein FinOps. Einziger neuer Cache: höchstens 40 Einträge, 10 Minuten.

**Manuelle Abnahme**
1. `al-agentura-2.2.0.vsix` über „Extensions: Install from VSIX…“ installieren, Fenster neu laden.
2. BC-Projekt so öffnen, dass der App-Ordner ein Workspace-Ordner ist.
3. Ticketverwaltung öffnen, Ticket mit Artikel-/Verkaufsbezug wählen, an den Agenten senden.
4. Im Prompt „In den Symbolen bestätigt“ oder den genannten Grund prüfen.
5. „Kontextstand prüfen“ öffnen: Vorschläge für `AGENTS.md` nur nach Sichtung übernehmen.

## Multi-App-Kontext & E2E-Regressionen (Auftrag 4, 2026-12-17)

Referenz: `AL/BusinessProjekt` (nur lesen). Mehrere `TODO.md` sind gewollt; die Ordner-/Dateiwahl bleibt.

- [x] MA-001 BUG-001: gemeinsame Ressourcen (Instructions, Standards, Harness) des übergeordneten Projekts finden, ohne Nachbarprojekte einzubeziehen; Pfade eindeutig
- [x] MA-002 BUG-002: Auftragstext nach Ticketstatus (Open, In Progress, Blocked, In Review, Done)
- [x] MA-003 BUG-003: historische Nachweise wählen keine Dateien und Regeln aus
- [x] MA-004 BUG-004: ausdrücklich genannte Objekte/Abhängigkeiten berücksichtigen, Herkunft kennzeichnen
- [x] MA-005 BUG-005: Widerspruchshinweise nur so stark wie der Beleg
- [x] MA-006 BUG-006: anwendbares Harness mit Ausführungsordner nennen, sonst sagen, dass keines gilt
- [x] MA-007 COMPAT-001: vorhandene Aktion zur Aktualisierung älterer Projekte dokumentieren
- [x] MA-008 Symbolauflösung nur für die gewählte App
- [x] MA-009 Regressionstests (Fixtures, manueller Weg und Agent Dispatch), `npm run verify`

### Ergebnis Auftrag 4 – Zur Prüfung

**Ursachen:** Der gewählte Ordner (`App/`) galt als Stamm für alles (BUG-001/006). Auftragstext war fest (002). Nachweisabschnitte zählten zum Fachtext (003). „Abhängigkeiten“ wurden nicht ausgewertet (004). Widerspruchstext klang wie ein Beweis (005).

**Verhalten jetzt:** Ordner- und Ticketwahl unverändert. Gemeinsame Regeln, Doku und Harness kommen aus dem belegten Projektstamm (ADR 0012); ohne Beleg wird nichts darüber gelesen. Mehrere `TODO.md` werden nicht angefasst.

**COMPAT-001 – ältere Projekte (nichts automatisch):**
- „AL Agent: Check Context Drift“, Ordner = Projektstamm („App (Projekt)“): ersetzt nach Auswahl unverändert erzeugte Dokumente; beim BusinessProjekt `AGENTS.md` und `docs/QUALITY.md`. Von Hand geänderte nur im Vergleich.
- „AL Agent: Improve Project“: abweichende Harness-Dateien nur zum Vergleich; Übernahme von Hand. Ohne neues `run.mjs` kein `--since`.

**Geprüft:** `npm run verify` mit VS Code 1.147.0 und 1.90.2 (macOS arm64), je 218/218; Szenarien auf echten Fixture-Ordnern mit nachgebildeter VS-Code-API für manuelles Paket und Agent Dispatch; `BusinessProjekt` nur gelesen (Prüfsumme unverändert) für fibu-002, AL-004, AL-005; echte AL-Extension an synthetischem Projekt: „Sales-Post Codeunit“, „Dimension Management“, „Customer Table“ bestätigt.

**Nicht geprüft:** Windows, Linux, echter Agentenlauf, `BusinessProjekt` in VS Code mit geladenen Symbolen.

**Grenzen:** Suche höchstens vier Ebenen nach oben. Ein Ordner ohne `al-agentura.json`-Eintrag, Git und geöffneten Elternordner erbt nichts. Bei weiteren AL-Projekten mit anderer Version im Fenster keine Symbolbestätigung.

**Manuelle Abnahme**
1. `al-agentura-2.2.0.vsix` neu installieren, `App.code-workspace` öffnen.
2. „AL Agent: Create Context Package“, Ordner „App“, Ticket fibu-002: Pflichtdokumente und Harness vorhanden, Prüfauftrag, kein `HelloWorld.al`.
3. AL-005 wählen: die drei Abhängigkeiten stehen im Paket; mit geladenen Symbolen sind die Objekte bestätigt.

## Ticketoberfläche (Praxistest, 2026-12-17)

- [x] UI-001 Ticketliste: Kopf, Filter und Knopfleiste fest, nur die Liste scrollt (unter 640 px Höhe scrollt die ganze Seite)
- [x] UI-002 Nach „Create Ticket“ nach oben springen; Erfolg als grüne Box mit „Öffnen“

Nachweis: Darstellung in Chrome mit echtem Seitenmodell, Skript und CSS geprüft (30 Tickets; Scrollposition 668 → 0); `npm run verify` VS Code 1.147.0 und 1.90.2. Abnahme in VS Code offen.

## Zweisprachigkeit Deutsch/Englisch (Auftrag 5, 2026-12-17) – Zur Prüfung

Entscheidung des Nutzers: Auch erzeugte Inhalte folgen **immer der VS-Code-Sprache** (deutsch bei `de*`, sonst englisch).

- [x] I18N-001 Oberfläche, Meldungen, Ticketformat, Kontextpaket, Agent-Prompts (`core/locale.ts`, `language.ts`)
- [x] I18N-002 `package.nls.json` / `package.nls.de.json`, Webview-Skript
- [x] I18N-003 Englische Vorlagen unter `resources/templates/en/`; Harness-Runner zweisprachig
- [x] I18N-004 Deutsche Projekte bleiben auf Englisch nutzbar (AGENTS-Überschriften, Ticketwerte); englische Stichwörter für Regelauswahl und Standardobjekte
- [x] I18N-005 `README.md` englisch, `README.de.md` deutsch, gegenseitig verlinkt

**Folge der Entscheidung:** Wird ein Projekt von jemandem mit anderer VS-Code-Sprache geprüft, gelten erzeugte, unveränderte Dokumente als veraltet und werden in seiner Sprache angeboten.

**Grenzen:** Die Marketplace-Seite zeigt immer `README.md` (englisch) mit Link auf Deutsch; eine Umschaltung nach Sprache gibt es dort nicht. Screenshots zeigen die deutsche Oberfläche. Projektdokumentation unter `docs/` bleibt deutsch.


**Nachweis:** `npm run verify` auf VS Code 1.147.0 und 1.90.2 (macOS arm64) mit 225/225 Unit-Tests, alle Host-Suiten (laufen auf Englisch); englische Ausgabe ohne deutschen Text (`tests/i18n.test.cjs`). **Offen:** Sichtprüfung in einem VS Code mit deutschem Sprachpaket und auf Englisch (Abnahme).

## Tickets löschen und Status in der Liste (2026-12-17) – Zur Prüfung

- [x] TL-001 Tickets ankreuzen (auch erledigte) und nach modaler Rückfrage löschen; „Send to Agent“ zählt weiterhin nur nicht erledigte.
- [x] TL-002 Status als Auswahlfeld in der Spalte Status, sofort gespeichert in der Schreibweise der Datei.

**Verhalten:** Gelöscht wird der gesamte Abschnitt des Tickets; andere `##`-Abschnitte bleiben. Abgelehnt bei inzwischen geändertem Ticket, doppelter Nummer, offenem Codeblock oder ungespeicherten Editor-Änderungen. Wird die höchste Nummer gelöscht, kann sie neu vergeben werden (steht in der Rückfrage). Die Auswahlfelder zeigen die englischen Statusnamen, nicht mehr die Schreibweise der Datei.

**Nachweis:** Unit-Tests (`removeTickets`, Auswahlfeld, Protokoll) und Host-Test `tests/host/tickets.cjs` (Status in der Zeile, Abbrechen, Löschen); `npm run verify` auf VS Code 1.147.0 und 1.90.2 (macOS arm64); Layout als Bild der Webview in Chrome geprüft (1100 und 560 px). **Offen:** Sichtprüfung und Abnahme in VS Code; Windows/Linux nicht getestet.

## E2E-Analyse SalesGuard (2026-12-17) – Umsetzung (Auftrag 6)

Grundlage: `AL/SalesGuard` (nur gelesen), 10 Claude-Code-Läufe SGD-001…010. E2E-008 ist gestrichen, E2E-007 auf fehlende Voraussetzungen begrenzt. Test-App-Auswahl und Modulabhängigkeiten sind geklärt und kein Generatorfehler. Reihenfolge wie nummeriert. Keine Commits, Pushes oder Veröffentlichungen.

**Ursache der falsch zugeordneten Nachweise (belegt im Sitzungsprotokoll SGD-009):** Das Agentenskript nahm den Text ab `## SGD-009` bis Dateiende als Ticketabschnitt und hängte die Nachweise an dessen Ende, also unter SGD-010. Kein Parser-, Zeilen- oder Extension-Fehler. Direkte Schreibzugriffe externer Agenten kann die Extension nicht verhindern, nur vorbeugen und nachträglich melden.

1. Ticketintegrität
- [x] SG-10 Abschnittsgrenzen im Auftrag nennen; falsch zugeordnete Nachweise erkennen und anzeigen.
2. Projektgrenzen
- [x] SG-11 Auftrag und erzeugte Regeln: im Projekt bleiben, fremde Symbole/Projekte nicht verwenden, fehlende Voraussetzungen als blockiert melden.
3. Sprache und Status
- [x] SG-01 Datumsformat folgt der Ticketdatei, nicht der VS-Code-Sprache.
- [x] SG-02 Auftrag nennt die exakten Statuswerte, Nachweisüberschrift und Datumsform der Datei.
4. Aufgabenart und Kontext
- [x] SG-03 „Filter“ u. a. lösen allein keine UI-Regeln aus.
- [x] SG-04 Aufgabenart erkennen (nur Doku, blockiert, API, UI).
- [x] SG-06 Einstiegspunkte enger.
5. Checklisten und Nachweise
- [x] SG-07 Prüfpunkte neuer Tickets passen zur Aufgabe.
- [x] SG-08 Widersprüche (Erledigt/Abnahme bei offenen Punkten) anzeigen, nichts ändern.
- [x] SG-09 Abgehakt, aber im Code nicht gefunden: melden, als Hinweis, nicht als Beweis.
6. Voraussetzungen und Gates
- [x] SG-05 Fehlende Symbole, Test-App, Prüfwerkzeuge im Auftrag nennen.
- [x] SG-12 Symbol-Gate nicht anwendbar, wenn sich nichts Symbolabhängiges geändert hat.
7. Lektüre
- [x] SG-13 Harness-Aufruf, Ablage und Status kompakt erklären; `harness/run.mjs` nicht lesen.
8. Abschluss
- [x] SG-14 Regressionstests, `npm run verify` (aktuelle und minimale Version), Grenzen dokumentieren.

**Umgesetzt:** `context/intent.ts`, `context/gaps.ts`, `tickets/integrity.ts`; Anpassungen in `context/package.ts`, `context/relevance.ts`, `agents/dispatch.ts`, `tickets/{parser,edit,templates}.ts`, `quality/gates.ts`, `architecture/documents.ts`, Ticketansicht.

**Nachweis:** `tests/e2e-salesguard.test.cjs`; `npm run verify` auf VS Code 1.147.0 und 1.90.2 (macOS arm64), 233/233 Unit-Tests, alle Host-Suiten; Paketauswahl gegen die Ausgangstickets von SalesGuard nachgerechnet (nur gelesen).

**Grenzen (Status „Zur Prüfung“):**
- Projektgrenzen und Nachweisplatz sind Anweisungen an den Agenten, keine Sperre. Die Befunde zeigen Fehler erst nachträglich.
- SG-06: höchstens 6 Einstiege je Ticket; die Auswahl beruht weiter auf Namen, nicht auf Procedures. SGD-009 nennt noch 6 Dateien.
- SG-09 meldet nur Haken ohne Nachweisabschnitt bei offenen/blockierten Tickets; ein Abgleich Haken ↔ Code findet nicht statt. „Nachweis passt nicht zur Anforderung“ wird nur über doppelte Nachweisabschnitte erkannt.
- SG-05: Sandbox, Testbibliotheken und Prüfwerkzeuge werden nicht eigens geprüft (`harness --doctor`).
- SG-12 und die neuen AGENTS-Regeln gelten für neu erzeugte Dateien; vorhandene Projekte übernehmen sie erst über Drift-Prüfung bzw. „Improve Project“.
- Eine deutsche Datei, die nur die Priorität „Normal“ enthält, gilt weiter als englische Prioritätsschreibweise (bestehende Festlegung).
- Kein neuer Agentenlauf; Wirkung auf Token und Verhalten nicht gemessen. Windows/Linux nicht getestet.


## Final Regression Fixes (2026-12-17) – Umsetzung (Auftrag 7)
Grundlage: SalesGuard-Läufe SGD-011/012/013 (Claude Code, nur gelesen). Keine Architekturänderung, SalesGuard unverändert, kein Commit.

**Bestätigt aus den Läufen (bleibt so):** Agent Dispatch; alle drei Tickets „Zur Prüfung“; deutsche Status- und Datumsformate; Nachweise im richtigen Abschnitt; Widersprüche weiter angezeigt; Drift erkennt und aktualisiert Dokumente und schützt bearbeitete; Pakete nach Aktualisierung veraltet; SGD-012 mit Doku-Checkliste; SGD-011 findet die Cockpit-Codeunit direkt; 26 JS-Tests des Testprojekts laut Agent bestanden.

- [x] FINAL-000 Projekt behält seine Dokumentsprache. Ursache: Erzeugung und Drift folgten der VS-Code-Sprache (nach Englisch und zurück wurden deutsche Dokumente übersetzt). Jetzt: `al-agentura.json` (`language`, neue Projekte) → Sprache der Tickets → `AGENTS.md` → VS Code. Beim Laden festgelegte Texte folgen jetzt der Projektsprache.
- [x] FINAL-001 Ausschlüsse (SGD-011). Ursache: „Verkaufscockpit“/„Drilldowns“ lösten UI aus, „Keine JavaScript-, CSS- oder Bridge-Änderungen“ wurde nur ignoriert. Jetzt zählen ausgeschlossene Teile (auch „Nicht-Ziele“, „ohne …“) gegen den Featurenamen.
- [x] FINAL-002 Ticketpflege (SGD-013). Ursache: keine eigene Aufgabenart; „Sprache und Datumsformat“ verlangte UI_TEXT. Jetzt: Paket mit Ticket, Abschnittsgrenzen, Regeln aus AGENTS.md, Grenzen, Prüfung; eigene Checklisten.
- [x] FINAL-003 Ticket-Ausgangsstand (SGD-012/013 prüften die Änderungen von SGD-011 mit). Jetzt: `--baseline`/`--since-baseline`; `preexisting`, `overlapping`, `lastKnown`.
- [x] FINAL-004 Sichere Harness-Aktualisierung. Ursache: „Improve Project“ überspringt vorhandene Harness-Dateien, Drift prüfte nur Markdown. Jetzt über die Drift-Seite, nur opt-in; Erkennung über Marker bzw. Prüfsummen ausgelieferter Stände.
- [x] FINAL-005 Fehlende Übersetzungen: Gate-Ergebnisse, Dokumentstände, Änderungsprotokoll, Beschreibung im eingeschränkten Modus; Status-/Prioritätslisten in der Oberflächensprache.

**Nachweis:** `tests/final-regression.test.cjs`; `npm run verify` auf VS Code 1.147.0 und 1.90.2 (macOS arm64), 244/244 Unit-Tests, alle Host-Suiten, VSIX 2.2.0 gebaut; Pakete für SGD-011/012/013 und die Drift-Vorschau gegen SalesGuard nachgerechnet (nur gelesen): SGD-011 ohne ControlAddIn-Regeln, Skripte und manuelle UI-Gates; SGD-013 nur AGENTS.md; Drift schlägt Deutsch vor, ergänzt nur `appliesTo` am Gate `symbols`, der eingetragene Cockpit-Test bleibt.

**Grenzen (Status „Zur Prüfung“):**
- SGD-011 bekommt weiter die Regeln zu Events, Fehlerbehandlung und Daten, weil Ausgangssituation und Akzeptanzkriterien die Buchungsvalidierung nennen.
- Aufgabenart und Ausschlüsse werden aus Stichwörtern erkannt, nicht verstanden.
- Den Ausgangsstand legt der Agent auf Anweisung an; fehlt er, gilt jedes Gate. Zuordnung je Datei; parallele Änderungen anderer zählen mit. Compiler und Analyzer beurteilen immer das ganze Projekt.
- Harness-Dateien ohne Marker gelten nur als unverändert, wenn sie exakt einem ausgelieferten Stand entsprechen. Vorhandene CI-Datei und UI-Tests werden nicht angefasst.
- Eine ältere Extension-Version lehnt `al-agentura.json` mit dem neuen Feld `language` ab (nur neu angelegte Projekte).
- Kein neuer Agentenlauf; Token und Agentenverhalten nicht gemessen. Windows/Linux nicht getestet.

## Release-Vorbereitung 2.2.0 (Auftrag 8, 2026-12-17) – Zur Prüfung

- [x] REL-001 Aufgeräumt: ungenutzte `src/commands/lock.ts`, leere Ordner, alte VSIX, `out/`, `artifacts/`; veraltete README-Screenshots.
- [x] REL-002 README englisch und deutsch neu; CHANGELOG 2.2.0 gegenüber 2.0.1; Beschreibung und Schlagwörter in `package.json`.
- [x] REL-003 Host-Test für die Harness-Aktualisierung über die Drift-Ansicht (`tests/host/v2-commands.cjs`).
- [x] REL-004 `npm run verify` mit VS Code 1.147.0 und 1.90.2 (macOS arm64), 244/244, Host, Restricted Mode, VSIX-Prüfung, installierte VSIX, Release-Check; Sprachumschaltung DE/EN aus dem gepackten VSIX mit nachgebildeter VS-Code-API; 41 Links geprüft.
- [ ] REL-005 Menschliche Abnahme, neue Screenshots, Veröffentlichung.

### Praktische Testergebnisse (Testprojekte nur gelesen)

**SalesGuard, 15 Tickets mit Claude Code.** Stand in der Ticketdatei: SGD-001…006, 008, 009 „Erledigt“ (vom Nutzer gesetzt); SGD-007 „Blocked“ (Test-App und Symbole fehlen, korrekt gemeldet); SGD-010 „Blockiert“ (Fachregeln fehlen); SGD-011…015 „Zur Prüfung“, **menschliche Abnahme offen**.

| Lauf | Beobachtung |
|---|---|
| SGD-001…010 | Grundlage für SG-01…14 |
| SGD-011…013 | Grundlage für FINAL-001…005 |
| Drift nach Sprachwechsel | 18 erzeugte Dokumente wieder deutsch (FINAL-000); Harness-Aktualisierung übernommen (FINAL-004) |
| SGD-014 | Ausgangsstand genutzt, Gesamtergebnis `pass` (10 Textprüfungen, Rest `not_applicable`), keine ControlAddIn-Regeln. **Nicht** als reine Dokumentation erkannt: Code-Regeln und -Checkliste im Paket |
| SGD-015 | Kurzpaket für Ticketpflege (FINAL-002), Ausgangsstand genutzt, `pass` |

Die Läufe nach den letzten Korrekturen sind SGD-014 und SGD-015; SGD-001…013 liefen auf früheren Ständen. Compiler- und Analyzer-Gates blieben im Testprojekt mangels Symbolen `blocked` bzw. `fail`; ein erfolgreicher Build in einer Kopie ist nur durch den Agentenbericht zu SGD-010 belegt.

**BusinessProjekt** (mehrere Apps, 8 Tickets): Befunde führten zu MA-001…009; danach nur durch Tests und nachgerechnete Pakete geprüft, kein neuer Agentenlauf.

### Bekannte Einschränkungen (stehen auch in README)

Aufgabenart regelbasiert; Checklisten nicht für jede Formulierung passend; erweiterte AL-Analyse braucht Symbole und Sprachdienst; Projektgrenzen sind keine Sperre; Ausgangsstand entsteht durch den Agenten (sonst gelten alle Gates); ältere Versionen lehnen `al-agentura.json` mit `language` ab; keine vergleichbaren Messungen zum Token-Verbrauch; Host-Tests unter Windows/Linux nicht manuell ausgeführt; Statusleistenhinweis nur bei einem Workspace-Ordner.
