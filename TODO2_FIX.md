# AL Agentura 2.0 — Nachbesserung (Regression Recovery und Development Readiness)

Stand: 14.12.2026 · Branch `version-1.1.0` · Auftrag: Nachbesserungsauftrag des Nutzers nach fachlicher Prüfung eines generierten Projekts. Ergänzt [TODO2.md](TODO2.md); dort nicht erfüllte Haken sind wieder geöffnet. Status `Zur Prüfung` nach technischer Umsetzung, `Erledigt` erst nach Nutzerabnahme. Kein Commit, Push oder Publish ohne Freigabe.

## Befund der Bestandsanalyse

| # | Befund (am Code belegt) | Ticket |
|---|---|---|
| B1 | `core/architecture/documents.ts` erzeugt `docs/CONVENTIONS.md` mit vier Zeilen; die V1-Regeln (`resources/templates/agent-docs/`) fehlen in V2-Projekten, ebenso `docs/SECURITY.md` und Teststrategie | 01, 02 |
| B2 | Kontextpaket kennt keine AL-Entwicklungsregeln | 03 |
| B3 | Standard/Modular nutzen weiter den V1-Generator (`createNewProjectDraft`): alle Objektordner, zehn Dokumente | 04 |
| B4 | `app.json` aus Agentura ohne `application`/`platform`/`target`; Test-App ohne Testbibliotheken | 05 |
| B5 | Microsoft-Integration in `011583a` vollständig entfernt. Befund AL Language 18.1: `al.go` hat keine Parameter und kein Fertig-Signal, fragt Pfad/Plattform selbst ab und lädt das Fenster neu | 06 |
| B6 | Keine Readiness-Prüfung; Compiler/Analyzer müssen manuell über Umgebungsvariablen gesetzt werden | 07, 08 |
| B7 | ControlAddIn-Starter ohne Host-Page und AL-Handler; in BC nicht aufrufbar | 09 |
| B8 | Nur drei JS-Logiktests; keine DOM-/CSS-Prüfung | 10 |
| B9 | Drift nur auf Aufruf, kein Update-Writer | 11 |
| B10 | „Improve Project“ ohne Ist-Soll-Befund | 12 |

## Tickets

Reihenfolge entspricht den Abhängigkeiten.

### FIX-01 (P0) Zentrale AL-Wissensbasis · TODO2: V2-020 · Voraussetzung: –
- [x] Versionierte, offline nutzbare Regelbibliothek in der Extension mit Quellen, Ebene (Plattform/Empfehlung/Projekt) und Versionsbezug.
- [x] Alle relevanten V1-Regeln und Quellen übernommen.
- [x] Jedes Projekt erhält sie automatisch (alle Profile, Setup, Improve).

**Abnahme/Tests:** Regressionstest: jede V1-Regelgruppe ist in jedem generierten Profil auffindbar; Verweise gültig.

**Stand (14.12.2026): Zur Prüfung.** `resources/templates/al-guidelines/` (Regelstand 1.0, 12 Dateien, 7 AL-Guidelines- und geprüfte Microsoft-Learn-Quellen), `core/guidelines.ts`; Neuanlage, Setup und Improve erhalten sie. Regressionstest `tests/guidelines.test.cjs`. Grenze: Regeln sind eigene Formulierungen und wurden nicht durch einen zweiten AL-Experten geprüft.

### FIX-02 (P0) Agent-Kontext, Projektaufnahme, Initialisierung · V2-020/021 · Voraussetzung: 01
- [x] AGENTS.md führt verbindlich zu Identität, Architektur, Modulen, AL-Standard, Security, Tests, Harness, Ticketablauf.
- [x] Projektaufnahme (Ziel, Prozesse, Schnittstellen, Entscheidungen, Verantwortlichkeiten, Standards), Übernahme einer Beschreibungsdatei; Unbekanntes als offen.
- [x] Eine Startdatei für den Agenten (7 Schritte aus dem Auftrag).

**Abnahme/Tests:** Inhalte aus Spec erscheinen in Projekt-/Modulkontext; nichts erfunden.

**Stand (14.12.2026): Zur Prüfung.** AGENTS.md mit Pflichtlektüre und Ticketablauf, `docs/AGENT_START.md`, `docs/SECURITY.md`, Projektaufnahme im Wizard inkl. Beschreibungsdatei; Unbekanntes als offen. Tests in `tests/guidelines.test.cjs`. Offen: Wirkung mit einem echten Coding Agent nicht geprüft.

### FIX-03 (P0) Ticketbezogene Kontextpakete · V2-020/022/050 · Voraussetzung: 01, 02
- [x] AL-Pflichtregeln und themenpassende Regeln, CA-Standard bei UI, Entscheidungen, Risiken, Objekte, Tests, Gates.

**Abnahme/Tests:** verschiedene Ticketarten erhalten passende Regeln; Budget kürzt nie Pflichtregeln.

**Stand (14.12.2026): Zur Prüfung.** AL-Standard, Konventionen und themenpassende Regeln sind Pflichtinhalt, dazu Objekte und Hinweise im Umfang. Tests in `tests/guidelines.test.cjs`, `tests/context.test.cjs`. Themenwahl ist eine Stichwortregel.

### FIX-04 (P1, Voraussetzung für 05/09) Eine Architecture Engine · V2-010/011/012 · Voraussetzung: –
- [x] Standard und Modular sind Vorauswahlen derselben Engine; nur benötigte Objektordner; Vorschau = Plan.

**Abnahme/Tests:** Golden Plans für Standard, Modular, Flach, Hybrid.

**Stand (14.12.2026): Zur Prüfung.** Alle vier Profile laufen über `core/architecture`; `presets.ts`. Unit-Tests grün; Host-Tests folgen mit FIX-15. Der V1-Generator `createNewProjectDraft` ist von keinem Command mehr erreichbar, bleibt als Writer-Testfixture.

### FIX-05 (P0) AL-Konfiguration und Test-App · V2-031 · Voraussetzung: 04
- [x] `application`, `platform`, `target`, Features, Affix, Verteilung (PTE/AppSource); Analyzer- und Launch-Konfiguration; Test-App mit korrekten Abhängigkeiten und Workspace-Roots; nichts erfunden.

**Abnahme/Tests:** generierte App- und Test-App kompilieren mit echtem `alc` und echten Symbolen.

**Stand (14.12.2026): Zur Prüfung.** `app.json` mit application/platform/target/features (Werte vom Nutzer, application-Vorschlag aus Runtime), Analyzer je Verteilung in `.vscode/settings.json`, `launch.json`-Platzhalter, Test-App mit Abhängigkeit zur App und optional Library Assert/Any (IDs aus microsoft/BCApps), Workspace ohne Doppelanzeige. Echter Nachweis: App und Test-App mit `alc` 18.1.43 und BC-29-Symbolen kompiliert (Exit 0), mit CodeCop/UICop/PTECop ohne Warnung. **Offen:** Variante mit Library Assert nicht kompiliert (Symbole fehlen lokal); Affix/Namespace nur für Starterobjekte angewandt.

### FIX-06 (P0) Microsoft AL Language Integration · V2-071 · Voraussetzung: 04, 05
**Auftrag geändert durch Nutzerentscheidung (14.12.2026):** Die Übergabe an `AL: Go!` wird entfernt; der Nutzer legt das AL-Projekt selbst an.
- [x] „Complete AL Project“ ergänzt das offene Projekt; getrennt vom Standalone-Gerüst.
- [x] Kein Aufruf von `al.go`, keine Fortsetzung über Fensterwechsel; `app.json` und `launch.json` bleiben unverändert.
- [x] Von AL-Werkzeugen während der Vorschau erzeugte Dateien machen die Vorschau nicht mehr ungültig.

**Stand (14.12.2026): Zur Prüfung.** `core/completion.ts`, `commands/completeProject.ts`, `core/volatileEntries.ts`. Host-Suite `al-completion.cjs`: Symbole/Snapshots nach der Vorschau, Abbruch, Wiederholung, keine Verschachtelung, eigener AL-Code nur als `.al.template`. Manueller Durchlauf durch den Nutzer offen.

### FIX-07 (P0) Readiness und Werkzeugerkennung · V2-040/071 · Voraussetzung: 06
- [x] Stufen laut Auftrag mit konkreten Aktionen; Compiler, Analyzer, .NET, Symbole automatisch finden; keine festen Benutzerpfade.

**Stand (14.12.2026): Zur Prüfung.** `AL Agent: Check Readiness` (`core/readiness.ts`), Erkennung in `harness/run.mjs --doctor`; Werkzeuge ohne Einstellungen gefunden (macOS real, andere Orte per Unit-Test mit synthetischem Home). **Offen:** Windows/Linux real nicht geprüft; „Sandbox-/Testbereit“ belegt nur Konfiguration, keine Verbindung.

### FIX-08 (P1) Gates, Analyzer, Build-Reihenfolge, CI · V2-030/040/041/042 · Voraussetzung: 07
- [x] Analyzer je Profil wirklich ausgeführt; App vor Test-App; Text- und Compilerprüfungen unterscheidbar; CI ohne vorgetäuschte Erfolge; Smoke-Test als solcher benannt.

**Stand (14.12.2026): Zur Prüfung.** Gate-Arten Textprüfung/Symbole/Compiler/Analyzer/Tests; App vor Test-App; CI getrennt in `static-checks` und `al-build` (übersprungen ohne `AL_BUILD_RUNNER`). Realer Lauf: `--build` im generierten Projekt mit `alc` 18.1 und BC-29-Symbolen → App und Test-App gebaut und analysiert, 0 Warnungen. **Offen:** CI-Workflow nie auf GitHub ausgeführt; AL-Tests in Sandbox nicht ausgeführt (kein Testbefehl, keine Sandbox).

### FIX-09 (P0) Vollständiger ControlAddIn-Starter · V2-023 · Voraussetzung: 05
- [x] Host-Page, AL-Handler, Berechtigungssatz, Ready/Response, Timeout, Doppelaktions- und Stale-Schutz, Payload-Prüfung beidseitig, Cleanup, Pagination, Dirty-Schutz; verbindliche UI-Regeln.

**Abnahme/Tests:** kompiliert mit `alc`; Verhalten in Browser geprüft; BC-Client getrennt als offen ausgewiesen.

**Stand (14.12.2026): Zur Prüfung.** Host-Page, Handler-Codeunit (TryFunction, Kontextprüfung), Berechtigungssatz; JS mit Timeout, Stale-/Doppelschutz, Pagination, Dirty-Schutz, Cleanup. Mit `alc` kompiliert; in Chrome headless hell/dunkel und 420 px geprüft (BC-Host simuliert), dabei Wortumbruch-Fehler gefunden und behoben. Ohne erfasste IDs entstehen die AL-Host-Objekte als `.al.template`. **Offen/blockiert:** nie im BC-Client ausgeführt.

### FIX-10 (P0) UI-Harness · V2-032 · Voraussetzung: 09
- [x] Automatische DOM-, CSS-/Theme-, Dialog-, Fokus-, Tastatur-, Filter-, Bridge-, Zustands- und Lifecycle-Prüfungen ohne Abhängigkeiten.

**Stand (14.12.2026): Zur Prüfung.** `harness/ui/`: `dom.mjs`, `ui.test.mjs` (9 DOM-Fälle), `css.test.mjs` (Tokens, Kontrast ≥ 4,5:1, Motion), Logiktests; 15/15 im generierten Projekt. **Grenze:** eigener Mini-DOM, kein Browser und kein BC-Nachweis.

### FIX-11 (P0) Drift und selektive Aktualisierung · V2-022/062 · Voraussetzung: 01, 02
- [x] Begrenzte Hintergrunderkennung; bestätigte Updates werden angewendet; manuelle Inhalte bleiben, Konflikte markiert, Änderungen protokolliert.

**Stand (14.12.2026): Zur Prüfung.** `core/context/update.ts`, `generation/updateDocuments.ts`, `commands/drift.ts`. Unveränderte erzeugte Dateien werden nach Auswahl und Bestätigung ersetzt, fehlende auf Wunsch angelegt, eigene AGENTS.md nur um einen markierten Abschnitt ergänzt, bearbeitete als Konflikt zum Vergleich angeboten; Protokoll `docs/al-agentura/UPDATES.md`. Statusleisten-Hinweis per Watcher (abschaltbar). Unit- und Host-Tests. **Grenze:** Hintergrund prüft nur erzeugte Dokumentation; neue Module im Code meldet erst „Check Context Drift“.

### FIX-12 (P1) Project Intelligence und Improve · V2-060/061 · Voraussetzung: 07, 11
- [x] Befunde mit Begründung und Vorschau; idempotent; Bestand bleibt.

**Stand (14.12.2026): Zur Prüfung.** `core/assessment.ts`: Befunde mit Grund und Behebungsweg als Bericht vor der Auswahl, passende Fähigkeiten als „empfohlen“; Ergänzung wie bisher additiv mit Vorschau. `al-agentura.json` wird nur auf Bestätigung aktualisiert, danach Dokumente einzeln angeboten. Unit- und Host-Tests. **Offen:** Trockenlauf mit echtem V1-Kundenprojekt nicht durchgeführt.

### FIX-13 (P1) AI FinOps · V2-050/051 · Voraussetzung: 03

> **FinOps-Teil entfallen (15.12.2026, Nutzerentscheidung):** Kostenübersicht, `finops/`-Dateien und Agentenregel entfernt. Grund: In Tests mit mehreren Agenten lieferten diese keine oder nicht zuordenbare Tokenzahlen, ein Agent schrieb ein unbekanntes Feld und machte die Datei unlesbar; der Aufwand für Nutzer und Agenten stand nicht im Verhältnis zum Nutzen. Die Tokenschätzung im Kontextpaket bleibt (`core/context/measure.ts`, `tests/measure.test.cjs`).
- [x] Pflicht/optional, Dubletten, Budgetüberschreitung, gemessen/geschätzt/unbekannt nachweisbar.

**Stand (14.12.2026): Zur Prüfung.** Kontextpaket weist Pflicht, optional, Dubletten, wegen Budget Ausgelassenes und Überschreitung getrennt aus; Token als gekennzeichnete Schätzung, Verbrauch „unbekannt“, keine behauptete Einsparung. `tests/context.test.cjs`, `tests/finops.test.cjs`. Grenze: Dubletten nur bei inhaltsgleichen Dateien.

### FIX-14 (P1) Developer Experience · V2-070 · Voraussetzung: 06
- [x] Zentraler Einstieg, Wiederaufnahme, verständliche Behebung.

**Stand (14.12.2026): Zur Prüfung.** Einstieg „AL Agent: Start“ (Create AL Project, Standalone, Fortsetzen, Readiness u. a.), Readiness mit Aktionsauswahl, Wizard-Entwurf für angepasste Architektur (7 Tage, geprüft, Name neu), Übergabe an AL: Go! fortsetzbar. Host-Test für Wiederaufnahme. **Offen:** Tastaturbedienung und Light/Dark nicht manuell geprüft.

### FIX-15 (P0) Regressionsmatrix, Doku, Release-Prüfung · V2-080/081/082 · Voraussetzung: alle
- [x] Testmatrix (18 Fälle) mit Ergebnis oder benanntem Blocker; Doku, README, Changelog; VSIX in isoliertem Profil.
- [ ] Marketplace-Screenshots neu aufnehmen (offen: nur manuell in VS Code möglich; README weist auf alte Stände hin).

**Stand (14.12.2026): Zur Prüfung, Screenshots offen.** `npm run verify` Exitcode 0: 141/141 Unit, Audit 0, Host `all`, `restricted`, `installed` (VS Code 1.147.0, isolierte Profile), VSIX 144 Dateien, Release-Check bestanden.

## Letzte Korrekturen (Auftrag vom 15.12.2026)

Umfang ausschließlich die sechs Punkte; App-Namen und Workspace-Struktur unverändert. Status `Zur Prüfung`.

- [x] **Publisher und ID-Ranges:** „Complete AL Project“ fragt für die Test-App den Publisher ausdrücklich ab (Vorschlag aus der App) und schlägt den ID-Bereich hinter dem der App vor; von/bis sind einzeln änderbar und werden geprüft (ganze Zahlen, von ≤ bis, keine Überschneidung mit der App). Die Fragen erscheinen nur, wenn eine Test-App angelegt wird und noch keine Festlegung gespeichert ist. `app.json` der App bleibt unverändert. `core/completion.ts`, `commands/completeProject.ts`. Test: `tests/completion.test.cjs`.
- [x] **AGENTS.md:** Ein beauftragtes Ticket autorisiert Umsetzung, Tests, Fehlerkorrekturen und Dokumentation; mehrere beauftragte Tickets werden ohne Zwischenabnahme nacheinander bearbeitet. Gestrichen: „Erst nach Zustimmung schreiben“ in `AGENT_START.md`, „nur das ausdrücklich genannte Ticket“, „nur auf ausdrücklichen Auftrag“ bei Testobjekten. Beibehalten: Nachfragen nur ohne benanntes Ticket; „Erledigt“ setzt der Mensch (blockiert aber nicht das nächste Ticket); keine Commits/Pushes/Deployments ohne Auftrag; keine stillen Überschreibungen. Geändert: erzeugte Dateien (`core/architecture/documents.ts`), V1-Vorlage `resources/templates/agent-docs/`, Repo-`AGENTS.md` §2. Test: `tests/guidelines.test.cjs`.
- [x] **AL Guidelines (Regelstand 1.1):** Als [P] galten Empfehlungen und Analyzer-Regeln. Umgestuft auf [E]: K-07, AR-03, CS-04, NM-06, UI-03, SC-01, SC-03, SC-05; gemischte Regeln (K-02, IN-01, TS-01, CS-04, UI-03) trennen Plattformanteil und Empfehlung im Text. [P] ist jetzt als „vom Compiler oder von Business Central erzwungen“ definiert. Dateiverweise präzisiert: `.vscode/launch.json`, `harness/evidence/latest.json`, `AppSourceCop.json` im App-Ordner, `docs/CONVENTIONS.md` im Projektstamm. **Grenze:** Die Einstufung wurde nicht von einem zweiten AL-Experten geprüft; Zweifelsfälle (z. B. ER-04 zu `TryFunction`, DU-05) blieben unverändert.
- [x] **Quality Gates:** Pflicht- und Ausführungsstatus sind getrennt. Eine wegen des Laufumfangs (`--static`, `--build`, `--automated`) nicht ausgeführte Pflichtprüfung behält `required: true` und erhält `excluded: true`; der Bericht führt `notExecutedRequired`, die Konsole zeigt `SKIPPED symbols [Pflicht]` statt „(optional)“ und nennt die Zahl nicht ausgeführter Pflichtprüfungen; Quick-Pick und `docs/QUALITY.md` entsprechend. Exitcodes und Gesamtergebnis eines Laufs gelten weiter nur für die ausgeführten Prüfungen (CI mit `--automated` bleibt lauffähig). Neu außerdem: Gate „Keine verschachtelten Apps“. Test: `tests/harness.test.cjs`.
- [x] **ControlAddIn:** (1) Bricht der Nutzer eine Navigation ab (ungespeicherte Eingabe), zeigt das Suchfeld wieder den tatsächlich angewendeten Filter; unveränderte Suche löst keine Anfrage aus. (2) Dialog: während einer laufenden Speicherung nicht schließbar; nur die erste Antwort zählt, spätere nach dem Schließen ändern nichts; ein werfender Handler beendet den Zustand; fehlerhafte Dirty-Prüfung zählt als „geändert“; Fokusfalle bei Fokus außerhalb und ohne bedienbare Elemente; Fokus nur auf noch vorhandenen Opener. (3) Bridge: fehlgeschlagene Aufrufe (Exception oder fehlender Host) zeigen eine Fehlermeldung, hinterlassen keinen Timeout, der sie später überschreibt, und blockieren das erneute Öffnen nicht; Fehlertext gekürzt. (4) Lifecycle: `pagehide` räumt Timer und Handler auf. (5) Arbeitsbereich: Add-in `RequestedHeight` 800 / `MinimumHeight` 480, Stretch bleibt; CSS füllt `html`, `body` und den Host vollständig. **Grenze:** Das Add-in läuft in einem iframe des Web-Clients und kann die Seite nicht verlassen; mehr Fläche als der Client zuweist (z. B. Kopfbereich, Navigation) ist nicht möglich. Fokusmodus füllt den iframe. Nicht im BC-Client geprüft. Tests: drei neue Fälle in `harness/ui/ui.test.mjs` (18/18).
- [x] **Gitignore:** `.altestrunner/` und `.vscode/rad.json` ausgeschlossen (`resources/templates/al.gitignore`, Test `tests/project.test.cjs`). Bestehende `.gitignore`-Dateien werden nicht verändert.

**Nachweise (15.12.2026):** `npm run compile` ohne Fehler; Unit 146/146; echter AL-Compiler und Analyzer über sieben Varianten (Standard, Modular, Flach, Hybrid, Add-in, kleines Add-in, Multi-App mit Test-App) bestanden, ohne AA0247; `npm run verify` Exitcode 0 (Host all, restricted, installed; VSIX-Prüfung, Release-Check). **Nicht geprüft:** BC-Client, AL-Tests in einer Sandbox, Windows/Linux, manueller Durchlauf der neuen Publisher-/ID-Abfrage im Development Host.

## Testmatrix

Umgebung: macOS arm64, Node 24.18.1, VS Code 1.147.0, `alc` 18.1.43 mit BC-29-Symbolen. „Kompiliert“ = App mit synthetischer `app.json` erzeugt und mit `run.mjs --build` (Compiler und Analyzer) ohne Fehler gebaut.

| # | Fall | Ergebnis | Nachweis / offen |
|---|---|---|---|
| 1 | Neues Projekt mit AL Language | **teilweise** | Nutzer legt an, „Complete AL Project“ im Host mit synthetischem Projekt; manueller Durchlauf offen |
| 2 | Neues Projekt ohne AL Language | bestanden | Host: Readiness meldet „AL Language fehlt“; Ergänzen ohne `app.json` legt nichts an |
| 3 | Standalone | bestanden | Host `new-project` |
| 4 | Standard | bestanden | Host; kompiliert |
| 5 | Modular | bestanden | Host; kompiliert |
| 6 | Flach | bestanden | Unit; kompiliert |
| 7 | Hybrid | bestanden | Unit; kompiliert |
| 8 | JS-ControlAddIn (interaktiv und klein) | **teilweise** | kompiliert, UI-/Bridge-/CSS-Tests, Chrome headless; BC-Client blockiert (keine Umgebung) |
| 9 | Multi-App mit Test-App | **teilweise** | App und Test-App kompiliert; Variante mit Library Assert und AL-Testlauf blockiert (Symbole, Sandbox) |
| 10 | Bestehendes V1-Projekt | bestanden | Host `v2-commands`, `existing-project`: Dateien byteidentisch |
| 11 | Bestehendes V2-Projekt | **teilweise** | Improve idempotent, Updates im Host; kein Fixture eines vor der Nachbesserung erzeugten V2-Projekts |
| 12 | Handbearbeitete Dokumente | bestanden | Host: Konflikt bleibt, AGENTS nur ergänzt |
| 13 | Workspace Trust / Restricted | **teilweise** | Host `restricted`; Trust-Wechsel zur Laufzeit nicht geprüft |
| 14 | Fensterwechsel, Reload, Wiederaufnahme | **teilweise** | Entwurf im Host; Übergabe über Fensterwechsel entfällt; echter Reload nicht geprüft |
| 15 | Abbruch aller Setup-Schritte | **teilweise** | Neuanlage-Schritte und Ergänzungsvorschau im Host; Profilauswahl von „Complete AL Project“ nicht einzeln |
| 16 | Save All nach Vorschau/Anlage | bestanden | Host: keine ungespeicherten oder unbenannten Dokumente |
| 17 | Kontextübergabe je Ticketart | **teilweise** | Unit-Tests je Themenart, Zwischenablage im Host; Wirkung mit echtem Agent nicht geprüft |
| 18 | Erkennung der AL-Werkzeuge | **teilweise** | macOS real, andere Orte mit synthetischem Home; Windows/Linux nicht geprüft |

V1-Regelregression: `tests/guidelines.test.cjs` prüft jede V1-Regelgruppe in jedem Profil.

## Protokoll

- 14.12.2026: FIX-01 bis FIX-04 umgesetzt; Unit-Tests 127/127.
- 14.12.2026: FIX-05, 09, 10 umgesetzt; 128/128, echter Compiler- und Browserlauf.
- 14.12.2026: FIX-06, 07, 08 umgesetzt; Unit 135/135, Host `all` und `restricted` bestanden (VS Code 1.147.0, isolierte Profile).
- 14.12.2026: FIX-11, 12 umgesetzt; Unit 139/139, Host `all` bestanden (ein Hänger im Testtreiber behoben).
- 14.12.2026: FIX-13, 14, 15 umgesetzt; `npm run verify` Exitcode 0.
- 14.12.2026: Befund aus manuellem Test (FIX-06): Nach `AL: Go!` wurde nur das Microsoft-Projekt angelegt. Laut Log war die Extension im neuen Fenster aktiv, die Anfrage gespeichert; das Fortsetzen hing an einer flüchtigen Meldung (im eingeschränkten Modus an gar keiner). Jetzt öffnet sich die Vorschau selbst, dazu Statusleisteneintrag und Fortsetzung nach Vertrauensbestätigung; `tests/pending.test.cjs`. Erneuter manueller Durchlauf offen.
- 14.12.2026: Zweiter manueller Test scheiterte („Vorschau veraltet“). Auf Nutzerentscheidung `AL: Go!`-Übergabe entfernt und durch „Complete AL Project“ ersetzt; `npm run verify` Exitcode 0 (141/141 Unit).
- 15.12.2026: Letzte Korrekturen (sechs Punkte) umgesetzt; Unit 146/146, `npm run verify` Exitcode 0. Zuvor: Befehle „Create Standalone Scaffold“, „Analyze Open AL Project“, „Setup Open AL Project“, „Open Project“, „Preview Architecture“ entfernt (Aufräumen läuft); Namespace-Zeile in Startdateien (AA0247); Schaltfläche „Arbeitsbereich öffnen“.

- 15.12.2026: FinOps entfernt (Nutzerentscheidung, siehe FIX-13): Befehl, `core/finops/{usage,project}`, `commands/finops.ts`, Tests, Start-Menüeintrag, AGENTS.md-Schritt 8, README-/Architektur-/Sicherheitsangaben. `measure.ts` nach `core/context/` verschoben. Geprüft: Compile, Unit-Tests, Host-Tests, VSIX, Release-Check (siehe Abschlusslauf).