# AL Agentura 2.0 — Master TODO

Stand: 14.12.2026 | Basis: bereitgestelltes ZIP AL-Agentura(4), Manifestversion 1.0.4 | Status: In Nachbesserung, siehe [TODO2_FIX.md](TODO2_FIX.md) (Branch `version-1.1.0`, Manifest 2.0.0)

## Auftrag und Arbeitsvertrag

AL Agentura wird von einem statischen Scaffold-Generator zu einer intelligenten, lokalen Entwicklungsinfrastruktur für Business Central ausgebaut. Ziel: Ein AL-Projekt nach fachlicher Beschreibung und technischen Bedürfnissen so vorbereiten, dass ein externer Coding Agent unmittelbar mit der Entwicklung beginnen kann. Keine nachträgliche manuelle Bereinigung der Ordnerstruktur, keine generischen Dokumentationsberge, keine unnötigen Kosten.

- Bestehendes `AGENTS.md`, `TODO.md`, `KONZEPT.md`, relevante ADRs, Modulbeschreibungen, Sicherheits- und Testregeln zuerst lesen. Diese TODO2.md ist der neue V2-Auftrag; V1-Historie bleibt erhalten. AGENTS.md um die V2-Lesereihenfolge und Statusführung ergänzen.
- Alle Tickets sind offen. Ein Ticket nach dem anderen in Abhängigkeitsreihenfolge bearbeiten; keine erneute Konzeptfreigabe für hier festgelegte Anforderungen verlangen. Bei nicht auflösbaren Sicherheits- oder Produktkonflikten dokumentiert stoppen.
- Nach jedem Teilpunkt diese Datei aktualisieren: Implementierung, reale Testnachweise, offene Risiken und Benutzerabnahme getrennt. Status `Zur Prüfung` nach technischer Fertigstellung, `Erledigt` erst nach Nutzerabnahme.
- TypeScript strict; Core möglichst rein und deterministisch; UI/Commands orchestrieren, Writer schreibt ausschließlich bestätigte Pläne. Keine unnötigen Dependencies, keine externen KI-Aufrufe, keine Telemetrie, keine automatische Installation oder Ausführung fremder Skripte. Lokaler Offline-Betrieb bleibt vollständig möglich.
- Keine ungefragten Änderungen vorhandener AL-Dateien, app.json, Git-Regeln oder Agent-Dokumentation. Bestehende Command-IDs und V1-Projekte kompatibel halten. Workspace Trust, URI- und Symlink-Schutz, erneute Konfliktprüfung, sichere Writer und Teilfehlerberichte erhalten.
- Vorhandene Funktionen wiederverwenden, nicht parallel neu implementieren. Keine vorgetäuschten Tests, Tokenmessungen, BC-Verbindungen oder Agent-Integrationen.

## IST-Befund aus V1.0.4

| Bereich | Tatsächlicher Befund | Konsequenz V2 |
|---|---|---|
| `src/ui/newProjectWizard.ts`, `src/commands/createProject.ts` | Standard/Modular, kommagetrennte Module; Create ruft Wizard mit `true` (structureOnly) auf | Flexible Anforderungserfassung; bestehenden struktur-only Ablauf respektieren |
| `src/core/alStructure.ts`, `src/core/structurePlan.ts`, `src/core/newProject.ts` | Zwei Profile; `objectTypes` existiert bereits im Strukturmodell, wird im Neuprojektpfad nicht weitergereicht; Manifestordner standardmäßig vollständig | Komponierbares Architekturmodell mit Auswahl je Modul und flachen Strukturen |
| `src/workspace/newProject.ts`, `src/generation/createNewProject.ts` | URI-Plan, Preflight, lokaler exklusiver Writer mit privatem Staging | Beibehalten und für neue Planarten gezielt erweitern |
| `src/ui/newProjectPreview.ts`, `src/ui/existingProjectPreview.ts` | `openTextDocument({content: ...})` erzeugt Untitled-Dokument; `showTextDocument({preview:true})` verhindert weder Dirty-Zustand noch Speichern | Beide Vorschauen durch dateifreie Tree-Webview ersetzen |
| `src/analysis/inspectProject.ts`, `src/core/projectModels.ts` | Begrenzter, lesender Struktur-/Metadatenscan; Modul-Kandidaten aus Ordnerstruktur | Evidenzbasierter Objekt-, App-, Ressourcen- und Abhängigkeitsindex |
| `src/core/agentDocs.ts` | Fester Satz von zehn Dokumenten, einziger Token PROJECT_NAME | Selektive, strukturbezogene Dokumentation und Kontextpakete |
| `src/commands/setupCurrentProject.ts` | preserve/standard/modular/bc-agent, Auswahl erkannter Module, Refresh vor Apply | Bewahrender Bestandsmodus mit gezieltem Upgrade |
| `package.json`, `scripts/`, `tests/`, `tests/host/` | Vier Commands, Build/Unit/Host/Restricted/Installed/VSIX- und Release-Prüfungen | Vorhandene Pipeline erweitern, nicht ersetzen |

Die Extension ist nach bisherigem AGENTS.md KI-frei und kein Orchestrator. V2 erweitert die Infrastruktur für externe Agenten, nicht die Extension zu einem autonomen KI-Dienst. Generierte Harness- und Testdateien gehören in Zielprojekte; bestehende Extension-Tests bleiben getrennt. Quellcode wurde statisch untersucht; keine V1-Tests ausgeführt (node_modules fehlen). Keine fachliche Semantik aus Dateinamen erfinden.

## Zielarchitektur

`ProjectIntent → ArchitectureSpec → Validation → GenerationPlan → Tree Preview → explizite Bestätigung → Preflight → Writer → Result`

Für Bestandsprojekte: `Inspection → ProjectIndex → evidenzbasierte Vorschläge → selektive Ergänzung → gleicher Plan-/Preview-/Apply-Vertrag`.

Neue Bausteine als Vorschlag (Dateinamen nach bestehender Konvention wählen): `core/architecture/`, `analysis/`, `core/context/`, `core/quality/`, `core/finops/`, `ui/`, `generation/`. Core-Modelle versionieren, Migration von V1-Manifests ausdrücklich testen. Bestehende GenerationPlan-Operationen create/skip/conflict, targetUri, reason und content als zentrale Schnittstelle verwenden. Keine zweite Schreibpipeline ohne zwingenden Grund.

## Reihenfolge

| Ticket | Inhalt | Voraussetzung |
|---|---|---|
| V2-000 | Baseline und Regression | – |
| V2-001 | Dateifreie Tree-Vorschau (Bugfix) | 000 |
| V2-010–013 | Intelligente Projektarchitektur | 001 |
| V2-020–022 | Context Engineering | 013 |
| V2-023 | Verbindlicher ControlAddIn-Entwicklungsstandard | 020–022 |
| V2-030–032 | Harness Engineering | 023 |
| V2-040–042 | Quality Gates | 032 |
| V2-050–051 | AI FinOps | 022 |
| V2-060–062 | Project Intelligence | 013, 022 |
| V2-070–072 | Developer Experience | 001, 042, 051, 062 |
| V2-080–082 | Migration, Tests, Marketplace | alle |

## V2-000 — Baseline und Regressionsvertrag

- [x] npm ci mit Lockfile in unterstützter Node-Umgebung; vorhandene Scripts und Testfixtures erfassen. Baseline für compile, test, test:host und relevante Release-Checks protokollieren.
- [x] Aktuelle Befehle, Profile, Template-Versionen, Writer-Sicherheitsregeln und Host-Testdriver dokumentieren. Keine generierten `out/`-Dateien manuell bearbeiten.
- [x] ADR für V2-Scope und Offline-/Provider-Neutralität erstellen. V1-TODO nicht überschreiben.

**Abnahme:** Baseline reproduzierbar; bereits bestehende Fehler separat dokumentiert; keine V1-Funktion entfernt. Fehlende AL-/Host-Umgebung klar als blockiert kennzeichnen.

**Stand V2-000 (14.12.2026): Zur Prüfung.** `npm ci`, compile erfolgreich; `npm test` 75/76, `test:host` rot – beide Fehler bestanden vor V2 und sind als Testdrift dokumentiert ([Baseline](docs/quality/V2-000.md)). [ADR 0007](docs/architecture/adr/0007-v2-scope.md), AGENTS.md §2a ergänzt. Keine BC-Sandbox vorhanden. Benutzerabnahme offen.

## V2-001 — P0: Intelligente, dateifreie Strukturvorschau

**Problem:** `confirmNewProject` und `confirmExistingProject` öffnen ein ungespeichertes Textdokument. Preview-Tab-Flag ist keine Read-only-Garantie. Save All kann eine unerwünschte Datei erzeugen; Nutzer muss das Dokument manuell schließen. Auch bestehende Projekte sind betroffen.

- [x] Gemeinsames Tree-ViewModel aus exakt dem zu bestätigenden `GenerationPlan` ableiten; Hierarchie anhand Pfadsegmenten, stabile Sortierung, eindeutige Knoten, implizite Eltern als solche markieren. Zähler direkt aus Planoperationen berechnen.
- [x] VS-Code-WebviewPanel als eigenständige temporäre Bestätigungsansicht implementieren (kein natives HTML-Modal behaupten). VS-Code-Theme-Variablen, Light/Dark/High Contrast, Folder/File-Icons, Baumlinien, Einrückung, expand/collapse, Tastaturbedienung und Scrollen. Kein externes CDN, keine unnötigen Karten.
- [x] Zielpfad, Architekturmodus, Ordner-/Dateianzahl, Neu/Vorhanden/Überspringen/Konflikt, Warnungen und offene Punkte anzeigen. Details für Dateien bei Bedarf aufklappen, .gitkeep optional ausblenden, ohne tatsächliche Plananzahl zu verfälschen.
- [x] Primäraktion `Projekt anlegen` bzw. `Fehlende Dateien anlegen`; Sekundäraktion `Zurück/Abbrechen`; X/Schließen/Dispose als Abbruch. Konflikte und leere Änderungspläne blockieren. Bestehende Ergebnisdialoge weiterhin korrekt verwenden; Verweis auf geschlossene Vorschau in Ergebnistext korrigieren.
- [x] Preview rein im Speicher halten: kein Untitled-Dokument, kein `workspace.openTextDocument({content})`, kein Workspace-File, keine Vorschau in Git, kein Export als Standard. Reale GETTING_STARTED.md nach erfolgreicher Anlage darf weiterhin geöffnet werden.
- [x] CSP mit Nonce, Text/HTML-Escaping bzw. sichere DOM-Textknoten, keine unvalidierten Webview-Nachrichten. Webview sendet nur Bestätigungs-/Abbruchaktionen; Extension behält autoritativen unveränderlichen Plan. Plan-ID/Session-ID prüfen; doppelte Bestätigung verhindern. Promise genau einmal auflösen, Listener entsorgen, Locks in finally freigeben. Änderungen nach Vorschau führen über bestehende Preflight-/Refresh-Mechanismen zu Blockierung oder neuer Vorschau.
- [x] Alte Text-Renderer höchstens als pure Diagnose-/Test-Helfer behalten; sämtliche Vorschau-Aufrufer und Host-Testdriver migrieren.

**Referenzdarstellung (Nutzerwunsch):**

```text
📁 Project
├── 📁 src
│   ├── 📁 Billing
│   ├── 📁 Metering
│   ├── 📁 Payments
│   └── 📁 Shared
├── 📁 docs
├── 📁 tests
├── 📁 harness
└── 📄 app.json
```

Die Darstellung zeigt immer den realen Plan, keine erfundenen Dateien. app.json nur bei tatsächlicher Anlage/Übernahme anzeigen.

**Abnahme/Tests:** Unit Tree-Hierarchie, Status, Escaping, Duplikate; echter Host für Neu-/Bestandsprojekt, Bestätigung, X, Abbruch, Konflikt, erneuten Start, doppelte Nachricht und Save All. Vor/nach Vorschau keine neuen Untitled-/Dirty-Dokumente; Abbruch erzeugt null Projektdateien; nach Bestätigung ausschließlich bestätigte Operationen. In Git-Testfixture keine zusätzlichen Preview-Dateien nach Save All. Vorhandene Dirty-Dokumente unangetastet lassen; Save All im Test nur kontrollierte Fixture. Manuelle Prüfung im Extension Development Host und installierter VSIX, Light/Dark.

**Stand V2-001 (14.12.2026): Zur Prüfung.** Baum-ViewModel `src/core/preview/tree.ts`, HTML/Client `src/core/preview/html.ts`, Panel `src/ui/planPreview.ts`; beide Bestätigungen migriert, kein `openTextDocument`/`showTextDocument` mehr in Vorschaupfaden. Alte Text-Renderer: `existingProjectPreviewText`/`newProjectPreviewText` nur noch als pure Diagnosehelfer. Tests: `tests/preview.test.cjs` 7/7 (Hierarchie, Status, Escaping/CSP, Tastatur, Doppelklick, 10.000 Einträge); `test:host` vollständig grün auf VS Code 1.147.0 inkl. echtem Panel (keine Untitled-/Dirty-Dokumente, Save All, Tab schließen = Abbruch), Bestätigen/Abbrechen/X, Konflikt/leer deaktiviert, gefälschte Session, paralleler Start. Die vorher roten Host-Erwartungen wurden an den struktur-only-Command angepasst.
**Offen:** visuelle Prüfung Light/Dark/High Contrast durch Nutzer; Save-All in einer Git-Fixture nur indirekt über „keine Dokumente“ belegt. Benutzerabnahme offen.

## V2-010 — Typisiertes ProjectIntent- und ArchitectureSpec-Modell

- [x] Projektbeschreibung, fachliche Module, Modulabhängigkeiten, technische Fähigkeiten, App-Grenzen, gewünschte Hierarchie und Dokumentations-/Testbedarf als validierte Daten modellieren. Explizite Wahl und abgeleitete Empfehlung unterscheiden; unbekannte Anforderungen markieren.
- [x] Je Modul Layout `flat`, `by-object-type` oder frei definierte Teilstruktur; globale Struktur ebenfalls flach/objektbasiert/modular/hybrid. AL-Objekttypen je Modul selektiv; keine Pflicht zu allen Objektordnern. Erlaubte benutzerdefinierte relative Pfade auch außerhalb src (docs/tests/harness/tools) und Ressourcen in Modulen. Einzelne Module dürfen direkt AL-Dateien enthalten.
- [x] Features unabhängig kombinieren: ControlAddIn JS/CSS/Assets, API/Integration, Reports/RDLC, Übersetzungen, Hintergrundprozesse, Test-App, UI-Tests, Harness, Testdaten, Multi-App. Feature allein erzeugt keine erfundene Geschäftslogik.
- [x] Versioniertes, deklaratives Schema mit Größen-/Tiefenlimits, Path-Traversal-/Case-/Datei-Ordner-Kollisionsprüfung, eindeutigen App-/Modul-IDs, Abhängigkeiten und Zyklusprüfung; Datenimport ohne Codeausführung.
- [x] Reine Empfehlungsengine mit nachvollziehbaren Regeln und Gründen; optionale Übernahme einer extern vom Nutzer/Agenten erstellten Spezifikation als validiertes JSON. Freitext wird nicht als zuverlässig semantisch verstanden ausgegeben; unsichere Vorschläge editierbar, keine KI-API erforderlich.

**Abnahme/Tests:** gleiche Inputs ergeben gleichen Spec/Plan; flach, hybrid, ungleichartige Module, ControlAddIn, Multi-App und ungültige Pfade als Fixtures; keine ungewählten Fähigkeiten; bestehende Profile abbildbar.

**Stand V2-010 (14.12.2026): Zur Prüfung.** `src/core/architecture/spec.ts`, `recommend.ts`: Schema 1, Limits, Pfad-/Case-/Zyklusprüfung; Empfehlung als Stichwortregel mit Grund, getrennt in `recommended`. Tests: `tests/architecture.test.cjs` (deterministisch, Round-Trip, Negativfälle). Benutzerabnahme offen.

## V2-011 — Komponierbarer Architecture Planner

- [x] Bestehende Manifest-/Planer-Infrastruktur erweitern; `objectTypes` bis zum Neuprojektplan durchreichen. Per-Modul-Auswahl und frei definierte Ordner gegen Spec validieren; featurebezogene Template-Fragmente deduplizieren.
- [x] Deterministisch Eltern zuerst, Dateien danach planen; .gitkeep nur in ausdrücklich gewünschten tatsächlich leeren Blattordnern, nicht neben geplanten oder vorhandenen Dateien. Keine pauschalen Objekttyp-Unterordner. _(nachgebessert, siehe TODO2_FIX.md)_
- [x] Single-App und bewusst gewähltes Multi-App-Layout unterstützen; app.json pro App nur über bestehende sichere Konfiguration/Übernahme oder explizit später. Keine erfundenen IDs, Runtimes, Testbibliotheken oder BC-Verbindungsdaten. App-Abhängigkeiten und Workspace-Folder konsistent planen.
- [x] Template-Ressourcen und Doc-Pfade aus einer autoritativen Spec ableiten; keine widersprüchlichen Generatoren. Sichere Writer- und Preflight-Verträge beibehalten, bei Multi-App erweitern ohne bestehende Roots zu überschreiben. _(nachgebessert, siehe TODO2_FIX.md)_

**Abnahme/Tests:** Golden Plans für reine AL-App ohne Unterordner, modulare Lösung, JS-Hybrid, Test-App, Harness und Multi-App; keine unnötigen Ordner; alle Pfade/Referenzen stimmen; Cancel, Collision, Stale und Teilfehler nachweisbar.

**Stand V2-011 (14.12.2026): Zur Prüfung.** `planner.ts`, `generate.ts`, `draft.ts`; gleicher Plantyp und Writer. Golden Plans in `tests/architecture.test.cjs`. Abweichung: Objekttypen werden über die neue Spec gesteuert; die V1-Schnellprofile bleiben bewusst unverändert (alle Objektordner). Cancel/Collision/Stale/Teilfehler über die unveränderten Writer-Hosttests belegt. Benutzerabnahme offen.

## V2-012 — Intelligenter Setup-Wizard

- [x] Bestehenden Wizard durch zusammenhängenden, übersichtlichen Flow erweitern: Ziel/Name → Beschreibung → Module/Features → Architektur → Tree Preview → Apply. Schnellmodus für einfache Projekte; Standard/Modular als kompatible Startoptionen, nicht als einzige Architektur.
- [x] Pro Modul Ordnerlayout und Objekttypen bearbeiten, freie Ordner hinzufügen/entfernen, Reihenfolge und Featurewahl ändern. Automatische Empfehlung mit Begründung; Änderungen regenerieren die Vorschau. Zurück erhält Eingaben, Abbruch schreibt nichts.
- [x] Optional Spec-Import aus einem externen Agenten; Validierungsfehler verständlich, keine automatische Agent-Ausführung. Vorhandenen structureOnly-Pfad und Microsoft-AL-Workflow aus `openProject.ts` und Tests verifizieren; kein zweites app.json und kein ungefragtes AL: Go!.

**Abnahme/Tests:** Neuprojekt ohne AL Language, mit vorhandenem AL-Setup, Schnellmodus und komplexem Hybrid; alle Schritte abbrechbar; finaler Plan identisch mit Vorschau; kein hängender Command-Lock.

**Stand V2-012 (14.12.2026): Zur Prüfung.** Schnellprofile plus „Angepasste Architektur“ (Übersichtsmenü, Module sortier-/entfernbar) und „Spezifikation importieren“. Host `tests/host/architecture.cjs`: Zurück aus Vorschau, Import, Ablehnung, Abbruch. **Offen:** Ablauf mit vorhandenem AL-Setup nicht eigens getestet; manuelle Bedienprüfung. Benutzerabnahme offen.

## V2-013 — Architekturbeispiele und projektbezogene Templates

- [x] Referenzfixtures: kleine Erweiterung (src flach); Billing/Metering/Payments/Shared (unterschiedliche Layouts); Lesewerk-artiger ControlAddIn (AL Bridge, Scripts/Styles/Assets); Scenario-Factory-artiger Harness; Multi-App mit separater Test-App. Nur synthetische Beispiele, keine Kunden- oder fremden Projektquellen.
- [x] Nur ausgewählte Fähigkeiten erzeugen Dateien; bei gewählten Test-/Harness-Features nutzbare, gekennzeichnete Starter statt leerer Platzhalterberge. Template-Version und Herkunft dokumentieren.
- [x] Validierung der generierten Verweise, Ressourcenpfade, JSON-Dateien und App-Grenzen.

**Abnahme/Tests:** Fixtures exakt nachvollziehbar und unabhängig; keine Phantommodule oder ungültigen Referenzen; AL-Kompilierbarkeit nur behaupten, wenn tatsächlich geprüft.

**Stand V2-013 (14.12.2026): Zur Prüfung.** Synthetische Fixtures `tests/fixtures/specs/` (small, billing, addin, harness, multiapp). Verweise, JSON, Ressourcen und Gates je Fixture geprüft. ControlAddIn- (addin) und Test-Codeunit-Starter (harness) mit AL Compiler 18.1.43 ohne Fehler kompiliert; die übrigen Fixtures enthalten kein AL. Benutzerabnahme offen.

## V2-020 — Context Engineering: kompakter Projektkontext

- [x] `AGENTS.md` als knapper Einstieg mit Regeln, relevanten Quellen, Ticketgrenzen und Verweisen; Detailwissen in bedarfsgerechte Module statt universeller Pflichtlektüre. Bestehendes festes Zehn-Dateien-Template kompatibel migrieren.
- [x] Projektfakten, Architekturentscheidungen, Konventionen, Schnittstellen, Risiken, Testbefehle und offene Fragen aus Spec/Index getrennt dokumentieren. Fakten mit Pfad/Quelle; unbekannte Fachlogik ausdrücklich offen. _(nachgebessert, siehe TODO2_FIX.md)_
- [x] Kontext nach Ticket und Modul zusammenstellen: direkte Abhängigkeiten, gezielte Quellpfade, passende Tests/Quality Gates; keine automatische Vollrepo-Kopie. Begrenztes Budget, Priorität Pflichtregeln > Ticket > direkte Abhängigkeiten > optionale Details; Auslassungen sichtbar. _(nachgebessert, siehe TODO2_FIX.md)_
- [x] Generierte Dokumentation nur bei Bedarf aktualisieren; Hash-/Versionsbezug für veralteten Kontext, Diff vor Änderungen, manuelle Inhalte erhalten. Keine Secrets, ungewählten Kundendaten oder Binärdateien.

**Abnahme/Tests:** zwei Tickets verschiedener Module erhalten unterschiedlichen relevanten Kontext; keine fehlenden Pflichtregeln; unbekannte Fakten nicht erfunden; Wiederholung stabil; keine Dubletten oder verwaisten Links.

**Stand V2-020 (14.12.2026): Zur Prüfung.** `src/core/context/`, `core/architecture/documents.ts`; alle Neuprojektprofile nutzen die bedarfsgerechte Dokumentation (FIX-02/04). „Setup“ in Bestandsprojekten behält die V1-Dokumentvorlagen und ergänzt die AL-Regeln. Benutzerabnahme offen.

## V2-021 — Agent-neutrale Kontextübergabe

- [x] Standardisierte Kontextpakete und Kopierprompt für externe Coding Agents; optional agent-spezifische Adapter für Codex, Claude Code, Copilot, nur mit nachgewiesenen Dateikonventionen und expliziter Auswahl. Kein Zwang zu einem Anbieter, kein API-Key.
- [x] Agent soll ausgewähltes Ticket lesen, Bestand prüfen, Änderungen implementieren, passende Gates ausführen, Evidenz dokumentieren und bei Scope-Konflikt stoppen. Keine Aufforderung alle Tickets ungefragt abzuarbeiten.
- [x] Adapter nutzen gemeinsamen Kontext, keine mehrfachen umfangreichen Anweisungsdateien; vorhandene Agent-Dateien überspringen oder gezielt bestätigten Diff anbieten. Keine Agent-Installation, keine automatischen Prompts an fremde Services.

**Abnahme/Tests:** generische Übergabe ohne installierten Agent funktioniert; adapterbezogene Dateien nur bei Auswahl; Kompatibilitätsangaben durch echte Prüfung oder als unbestätigt markieren.

**Stand V2-021 (14.12.2026): Zur Prüfung.** Kopierprompt/Paket über „Create Context Package“; Adapter CLAUDE.md und Copilot nur bei Auswahl in „Improve Project“, als ungeprüft gekennzeichnet; Codex liest AGENTS.md direkt. **Offen:** Wirkung mit den Agenten selbst nicht geprüft. Benutzerabnahme offen.

## V2-022 — Kontextpflege und Drift-Erkennung

- [x] Änderungen an Spec, Modulindex, app.json und relevanten Dateien erkennen (gezielt/debounced, kein dauernder Vollscan); stale-Kontext kennzeichnen und Update-Plan anbieten.
- [x] Nutzeränderungen in Dokumentation schützen; generierte Abschnitte mit Herkunft/Hash identifizieren, Konflikte anzeigen; keine stillen Überschreibungen.
- [x] Ticketbezogene Kontextvorschau mit Dateianzahl, Größe, fehlenden Quellen und Ausschlüssen; gezielte Aktualisierung und Copy-Aktion.

**Abnahme/Tests:** geändertes Modul invalidiert betroffene Pakete; unveränderte Dokumentation bleibt stabil; keine Schreibvorgänge ohne Freigabe.

**Stand V2-022 (14.12.2026): Zur Prüfung.** Nachbesserung FIX-11: Watcher mit Statusleisten-Hinweis, bestätigte Aktualisierung unveränderter Dokumente, Konflikte als Vergleich, Protokoll. Hintergrundprüfung nur für erzeugte Dokumentation. Benutzerabnahme offen.

## V2-023 — Verbindlicher ControlAddIn-Entwicklungsstandard (UI/UX und Architektur)

**Ziel:** Die wiederkehrenden Anforderungen des Nutzers an interaktive Business-Central-JS-ControlAddIns werden als versioniertes, mitgeliefertes Regelprofil implementiert. Keine erneuten individuellen Prompts erforderlich. Das Profil gilt standardmäßig für interaktive Workspaces, Dashboards und Cockpits; bei kleinen eingebetteten Steuerelementen nicht anwendbare Regeln begründet kennzeichnen. Reine AL-Projekte erhalten keine JS-Pflichtlektüre.

### Automatische Agent-Integration

- [x] Eine zentrale Template-Quelle für `docs/engineering/CONTROLADDIN_STANDARD.md` anlegen; bei JS-ControlAddIn-Auswahl automatisch generieren und in AGENTS.md als verpflichtende Lektüre vor UI-/Bridge-Arbeiten referenzieren. Ticket-Kontext und Quality Gates müssen die relevanten Regeln einschließen. Bei später erkanntem oder hinzugefügtem ControlAddIn einen bestätigbaren Ergänzungsplan anbieten.
- [x] Regelprofil versionieren, Geltungsbereich und Pflicht/optional/nicht anwendbar modellieren; Abweichungen nur ausdrücklich und begründet dokumentieren. Keine Kopien langer Regeln in mehreren Agent-Dateien. Bestehende Nutzerinhalte schützen; keine ungefragte Überarbeitung vorhandener UI.

### Verbindliche Standardfunktionen und Designregeln

- [x] Professionelle BC-nahe, Fluent-inspirierte, ruhige und großzügige Oberfläche; klare Typografie, konsistente Abstände, dezente geometrische Elemente und sparsame funktionale Animationen. Keine Kachel-/Kartenwände, dekorativen vertikalen Farblinien, redundanten Überschriften, Begrüßungen oder Mandanteninformationen. Karten nur bei konkretem funktionalem Nutzen. Diagramme ohne Farbverläufe. Keine unnötigen externen UI-Abhängigkeiten.
- [x] Light/Dark mit zentralen Design-Tokens, ausreichendem Kontrast, lesbaren Icons und Logos; Theme-Wechsel ohne Verlust des Arbeitszustands. Keine fest verdrahteten hellen Hintergrundfarben oder unsichtbaren Tooltip-Texte. Host-Theme nur über nachgewiesenen Mechanismus beziehen, andernfalls explizite Theme-Auswahl bzw. dokumentierten Fallback anbieten.
- [x] Vollbild-/Fokusmodus für umfangreiche Arbeitsbereiche mit eindeutiger Aktion zum Öffnen und Verlassen, Escape soweit konfliktfrei, Zustandserhalt und sauberem Resize. BC-Host-/Iframe-Grenzen respektieren; bei fehlender echter Fullscreen-Unterstützung nutzbaren Fokusmodus anbieten und Einschränkung offenlegen. Kein vorgetäuschtes browserweites Vollbild.
- [x] Schmale, fixierte Navigation und dauerhaft erreichbare Hauptaktionen bei umfangreichen Workspaces; keine unnötigen Header, verschachtelten Scrollbereiche oder horizontalen Überläufe. Responsive Layouts, sinnvolle Inhaltspriorisierung, Tastaturnavigation, sichtbarer Fokus und Reduced Motion.
- [x] Direkte Drilldowns aus Kennzahlen, Diagrammen und Listen zu exakt passenden Datensätzen; nachvollziehbare Datensatzanzahlen, konsistente Filter und Reset; Drilldown verwendet denselben fachlichen Filterkontext wie die angezeigte Kennzahl. Keine Dummy-Aktionen oder dekorativen klickbaren Elemente. BC-Standardseiten dort nutzen, wo fachlich sinnvoll; möglichst wenig unnötige Kontextwechsel.
- [x] Dialoge mit X, Escape und Outside-Click soweit sinnvoll; bei ungespeicherten Änderungen immer Schutz vor Datenverlust, auch bei Navigation und Fokusmodus-Wechsel. Fokus nach Schließen zurückgeben; keine doppelten Submit-Aktionen. Destruktive Aktionen ausdrücklich bestätigen.
- [x] Loading-, Empty-, Error- und Success-Zustände sauber abbilden; Fortschritt bei langen Vorgängen, verständliche Rückmeldungen, Retry nur sicher und sinnvoll; keine blockierende Oberfläche oder erfundene Fortschrittswerte. Diagramm-Tooltips korrekt positionieren, nicht abschneiden; Zahlen, Einheiten, Filter und Legenden fachlich korrekt.
- [x] Große Datenmengen über bedarfsgerechte Abfragen, Pagination/Virtualisierung, gezielte Aktualisierung und entprellte Filter behandeln. Keine Volltabellen-Übertragung oder unnötige Re-Renders; veraltete asynchrone Antworten dürfen neuere Zustände nicht überschreiben. Performance mit repräsentativen Daten messen.

### Technischer Standard

- [x] AL verantwortet Geschäftslogik, Berechtigungen, Mandantentrennung, Datenvalidierung und Buchung; JS verantwortet Darstellung und Interaktion. Typisierte/versionierte AL-JS-Bridge-Verträge, initialer Ready-Handshake, klare Fehler-/Antwortkorrelation, sichere Payload-Validierung, Lifecycle/Resize/Cleanup und Wiederinitialisierung. JS ist keine Sicherheitsgrenze.
- [x] Ressourcen lokal bündeln, keine ungefragten CDN-Aufrufe, keine Secrets im Browser, sichere DOM-Ausgabe statt ungeprüfter HTML-Injektion. Standardfunktionen modular wiederverwenden, nicht pro Ansicht duplizieren. BC-Standardprozesse und Berechtigungen nicht umgehen. Keine automatische fachliche Datenänderung allein durch UI-Initialisierung.
- [x] Bei ausgewähltem JS-Workspace einen minimalen, funktionalen und frameworkneutralen Starter für Theme, Layout, Fokus, Dialoge, Status, Bridge und Filterzustand anbieten; nur benötigte Bausteine erzeugen. Keine erfundene Geschäftslogik, keine universelle Dashboard-Kachelwand. Generierung und Doku müssen dieselben Regeln abbilden. _(nachgebessert, siehe TODO2_FIX.md)_

### Akzeptanz und Tests

- [x] Neuprojekt mit JS-Workspace erhält das Regelprofil automatisch, AGENTS.md verweist darauf und UI-Tickets erhalten die relevanten Pflichtregeln ohne zusätzlichen Nutzerprompt. Reine AL-Fixture erhält keine JS-Dateien oder JS-Pflichtregeln. Bestandsprojekt und später hinzugefügtes Feature über bestätigten Plan testen.
- [x] V2-032/V2-040 um anwendbare Pflichtprüfungen ergänzen: Theme/Kontrast, Resize/Vollbild/Fokus, Navigation/Scroll, Filter-/Drilldown-Konsistenz, Dirty-Dialog-Schutz, Tooltip, Loading/Error/Empty, Bridge-Lifecycle, Berechtigungsgrenzen, Performance. Visuelle Prüfung mit unterschiedlichen Viewports und beiden Themes; Mock-Nachweise und reale BC-Host-Nachweise getrennt führen. Nicht verfügbare Pflichtprüfung als blocked, nicht als pass.
- [x] Referenzdesigns aus Lesewerk, WorkHub, OPOS Match, Projektwerk, Startwerk und SIF nur als fachliche Orientierung verwenden; keine Annahme über deren ungeprüften Quellcode, keine Übernahme fremder Ressourcen. Alle Anforderungen sind durch dieses Regelprofil explizit beschrieben.

**Abnahme:** Ein Agent kann aus einem neu generierten Projekt allein anhand AGENTS.md, Regelprofil und Ticketkontext die gemeinsamen UI-/UX- und technischen Anforderungen erkennen und implementieren. Keine wiederholten Standard-Prompts nötig; fachliche projektspezifische Anforderungen bleiben separat. Reale BC-Kompatibilität nur nach tatsächlicher Prüfung behaupten.

**Stand V2-023 (14.12.2026): Zur Prüfung.** Regelprofil CA 1.0 (`resources/templates/v2/controladdin/`), automatisch mit AGENTS-Verweis, Kontextpaket und Gates; reine AL-Projekte ohne JS. Starter syntaktisch, per Bridge-Prüfung und AL-Compiler geprüft. **Offen:** Starter nie im echten BC-Client oder visuell (Light/Dark, Viewports) geprüft; Cleanup/Resize nur einfach (Neuaufbau, Flex-Layout). Referenzdesigns: kein fremder Code verwendet. Benutzerabnahme offen.

## V2-030 — Harness Engineering: reproduzierbare Entwicklungsabläufe

- [x] Optionales `harness/`-Paket im Zielprojekt mit versioniertem Runner-Vertrag, Konfiguration, Anleitung, erlaubten Aktionen, Timeout/Abbruch, Exitcodes und maschinenlesbarer Evidenz. Plattformneutral, keine absoluten lokalen Pfade.
- [x] Harness-Schritte für Preflight, Build, statische Checks, Tests und Evidence; einzelne Schritte explizit konfigurierbar, unbekannte/fehlende Tools als blocked/skipped ausweisen. Keine Fake-Runner mit immer grünem Ergebnis.
- [x] Ausführung nur im vertrauenswürdigen Workspace nach explizitem Nutzerauftrag; erlaubte Befehle/Argumente prüfen, keine Shell-Interpolation untrusted Inputs, keine Secrets in Logs. Keine automatische Publish-/Deploy-Aktion.

**Abnahme/Tests:** Runner mit synthetischen Pass/Fail/Timeout/Cancelled/Blocked-Fällen; dokumentierte Voraussetzungen; wiederholbar; Prozesse bei Abbruch beenden; Restricted Mode blockiert Ausführung.

**Stand V2-030 (14.12.2026): Zur Prüfung.** `resources/templates/v2/harness/run.mjs`; `tests/harness.test.cjs` mit echten Prozessen: Pass/Fail/Timeout/Cancel/Blocked; Host: Restricted Mode blockiert. Benutzerabnahme offen.

Nachbesserung FIX-07/08: Werkzeuge werden automatisch gefunden; Gate-Arten unterscheiden Text, Symbole, Compiler, Analyzer, Tests.

## V2-031 — AL-Test-App, Testdaten und Sandbox-Schutz

- [x] Optionale Test-App als separater App-Root mit bewusst konfigurierter ID, Runtime, Dependencies und Testbibliotheken. Test-Codeunits/Fixtures nur bei ausgewählten Fähigkeiten; keine Testobjekte in Produktiv-App mischen, sofern nicht explizit gewünscht.
- [x] Testdatenstrategie für Szenarien, Randfälle, Wiederholbarkeit, Isolation und Cleanup. Keine echten Kundendaten. Scenario Factory optional als externe Testdatenquelle referenzierbar, keine Pflichtabhängigkeit oder erfundene API.
- [x] BC-Testausführung nur über nachgewiesenen und konfigurierten Mechanismus; Sandbox/Testziel verifizieren, produktive Ziele sperren, keine automatische Installation/Publikation. Fehlende BC-Umgebung eindeutig blockiert.

**Abnahme/Tests:** gültige App-Grenzen; Sandbox-Guard und falsche Umgebung als Negativtests; echte AL-Tests nur bei verfügbarer Umgebung belegen.

**Stand V2-031 (14.12.2026): Zur Prüfung.** Test-App als eigener Root, Starter-Codeunit nur mit erfasster AL-Konfiguration, `tests/data/README.md`, Sandbox-Sperre getestet. **Offen:** Testbibliotheken werden nicht vorausgesetzt/erfunden; die Sandbox-Prüfung wertet nur Typ und Namen aus; keine echten AL-Tests (keine BC-Umgebung, Gate `blocked`). Benutzerabnahme offen.

## V2-032 — ControlAddIn-Harness und UI-Prüfung

- [x] Für JS-ControlAddIn optional lokale JS-/CSS-Prüfung, Bridge-Vertragsfixtures, DOM-/UI-Tests und Ressourcenprüfung vorbereiten; keine Browser-/Framework-Abhängigkeit ohne Auswahl.
- [x] AL↔JS-Events/Prozeduren, Ressourcenpfade und Fehlerbehandlung nachvollziehbar dokumentieren. Tests gemäß V2-023 für alle anwendbaren ControlAddIn-Pflichtanforderungen vorsehen; nicht für reine AL-Projekte erzwingen.
- [x] Browser-Mocks von echten BC-Integrationstests unterscheiden; keine Behauptung, Mock beweise BC-Kompatibilität.

**Abnahme/Tests:** JS-Feature erzeugt passende Harness-Schritte; ohne JS keine JS-Toolchain; defekter Bridge-/Ressourcenvertrag wird nachweisbar erkannt.

**Stand V2-032 (14.12.2026): Teilweise, Zur Prüfung.** JS-Syntax, Bridge-Vertrag, Ressourcen und Logiktests vorhanden; defekte Verträge werden erkannt. **Offen:** keine CSS-Prüfung und keine DOM-Tests (bräuchte eine DOM-Abhängigkeit). Benutzerabnahme offen.

## V2-040 — Quality-Gate-Framework

- [x] Typisierte Gate-Definitionen mit ID, Scope, Voraussetzungen, Ausführungsart, Timeout, Severity und Ergebnissen `pass/fail/blocked/skipped/cancelled`. Ein Pflichtgate ohne Ergebnis darf nicht grün sein.
- [x] Kern-Gates: Spec/Plan-Integrität, Manifest/app.json, Pfade/Referenzen, AL-Build, Analyzer, AL-Tests; optional JS/Bridge/UI, Doku-Konsistenz und Secrets-/Artefaktprüfung. Projektfähigkeiten bestimmen relevante Gates.
- [x] Verfügbare AL-Compiler-/Analyzer-Integration anhand unterstützter Versionen verifizieren; CodeCop/AppSourceCop/PerTenantExtensionCop/UICop nur bei passendem Projektprofil konfigurieren; keine pauschalen Microsoft-Pflichten behaupten.

**Abnahme/Tests:** Gate-Matrix je Architektur; reproduzierbare Zustände, Pflichtgate blockiert Freigabe; Compiler fehlt → blocked, nicht pass; Unit- und Host-Tests.

**Stand V2-040 (14.12.2026): Zur Prüfung.** Gate-Matrix `src/core/quality/gates.ts`. Reale Läufe mit `alc` 18.1.43 (.NET 10) und BC-29-Symbolen: CodeCop, UICop und PerTenantExtensionCop ohne Warnung; AppSourceCop ausgeführt und erwartungsgemäß mit Fehlern zu fehlenden Publisher-Angaben. **Offen:** nur diese Compiler-Version; keine AL-Tests. Benutzerabnahme offen.

## V2-041 — Gate-Ausführung und Evidence

- [x] Harness und Extension verwenden gemeinsamen Gate-Vertrag; echte Exitcodes, Dauer, Toolversion, Scope und begrenzte bereinigte Logs erfassen. Ergebnis an Git-Revision oder Inhaltsfingerprint binden; stale bei Änderungen.
- [x] Ergebnisübersicht mit Fehlerpfad, Ursache, nächstem konkreten Schritt und optionalem Sprung zur Datei; keine Duplikatberichte. Evidence lokal, bewusst persistiert, generierte Artefakte zielgerichtet ignorieren.
- [x] Kein automatisches Fixen, Deployen oder Unterdrücken fehlerhafter Gates. Wiederholung gezielt pro Gate.

**Abnahme/Tests:** Fail/Blocked/Pass mit echten lokalen Fixture-Prozessen, Timeout, Cancel, Redaction, Drift. Keine falsche Freigabe.

**Stand V2-041 (14.12.2026): Teilweise, Zur Prüfung.** Ein Runner für Konsole, CI und VS Code; Ergebnisliste mit Sprung zur Datei; Nachweis nur auf Wunsch, Fingerprint, Redaktion; Host-Lauf belegt. **Offen:** Toolversion wird nur für Node erfasst; gezielte Wiederholung einzelner Gates nur in der Konsole (`--gate`). Benutzerabnahme offen.

## V2-042 — Projekt-DoD und CI-Integration

- [x] Generierte Ticket-DoD und Projekt-DoD an ausgewählte Gates koppeln. Pflicht-/optionale Prüfungen dokumentieren; Nutzerabnahme separat.
- [x] Optional CI-Beispiel auf Basis tatsächlich konfigurierter Runner erzeugen, ohne Secrets oder automatische Deployment-Stages. Lokal/CI gleiche Gate-IDs und Semantik.

**Abnahme/Tests:** fehlgeschlagenes Pflichtgate liefert nicht erfolgreichen Gesamtstatus; fehlende Umgebung transparent; CI-Datei nur bei Wahl; keine ungewollte Remote-Ausführung.

**Stand V2-042 (14.12.2026): Zur Prüfung.** `docs/QUALITY.md` und Ticketvorlage an Gates gekoppelt; CI nur bei Auswahl, `--automated`. **Offen:** CI-Beispiel nie auf einem CI-Dienst ausgeführt. Benutzerabnahme offen.

## V2-050 — AI FinOps: Kontextbudget und Messbarkeit

- [x] Pro Kontextpaket Dateianzahl, Bytes, Zeichen und optional Token-Schätzung aus explizit angegebenem Tokenizer/Modell bzw. klar deklarierter Heuristik erfassen. Gemessen, geschätzt und unbekannt strikt trennen.
- [x] Budgetgrenzen pro Ticket/Paket; doppelte Inhalte vermeiden, optionale Details auslagern, große Dateien gezielt referenzieren. Pflichtregeln nie still abschneiden; bei zu kleinem Budget warnen.
- [x] Vergleich vor/nach Optimierung mit identischer Eingabebasis; keine garantierten Kosteneinsparungen behaupten. Keine Agent-Logs ungefragt lesen oder übertragen.

**Abnahme/Tests:** deterministische Größen, Budgetüberschreitung sichtbar, Unicode-Fälle, Dubletten, Pflichtkontext bleibt erhalten; unbekannter Tokenverbrauch niemals als 0 ausgeben.

**Stand V2-050 (14.12.2026): Zur Prüfung.** `core/context/measure.ts` (zunächst `core/finops/`); Budget einstellbar (`alAgentura.context.budgetCharacters`), Vergleich gegen alle Dokumente; Tokens als gekennzeichnete Schätzung. `tests/measure.test.cjs`, `tests/context.test.cjs`. Benutzerabnahme offen.

## V2-051 — Freiwillige Verbrauchs- und Kostenübersicht

> **Entfallen (15.12.2026, Nutzerentscheidung):** Die Kostenübersicht (Befehl „FinOps“, `finops/`-Projektdateien, Agentenregel zum Erfassen des Verbrauchs) wurde wieder entfernt: zu aufwändig und über verschiedene Agenten nicht zuverlässig (Agenten lieferten keine oder nicht zuordenbare Tokenzahlen). Erhalten bleibt die Größen- und Tokenschätzung im Kontextpaket (V2-050).

- [x] Optionaler Import vom Nutzer bereitgestellter Usage-Daten über versionierte Adapter; Anbieter/Modell, Input/Output/Cache-Kategorien, Zeitraum, Quelle und Einheit explizit. Preise manuell bzw. aus bereitgestellter Preistabelle mit Datum/Währung; keine hartcodierten aktuellen Preise.
- [x] Tatsächliche Usage vs. Schätzung und tatsächliche Abrechnung vs. rechnerischer Preis unterscheiden. Fehlende Werte unbekannt, Abonnement-/Flatratekosten nicht als tokenbasierte API-Kosten darstellen.
- [x] Lokale, deaktivierbare Speicherung; Löschfunktion; keine Telemetrie. Keine angebliche Live-Überwachung von Codex/Claude/Copilot ohne belegte Schnittstelle.

**Abnahme/Tests:** Rechenfixtures für Input/Output/Cache, fehlende Preise, gemischte Währungen und unbekannte Daten; keine Doppelzählung; keine Datenübertragung.

**Stand V2-051 (14.12.2026): Zur Prüfung.** Formate `al-agentura-usage`/`al-agentura-prices` v1, lokal, abschaltbar, löschbar. Rechen- und Negativtests; Host: Import und Löschen. Benutzerabnahme offen.

## V2-060 — Project Intelligence: strukturierter Bestandsindex

- [x] Bestehenden begrenzten, read-only Scan erweitern: mehrere app.json/App-Roots, AL-Objektart/ID/Name, Erweiterungsziele, Modulzuordnung, Dependencies, ControlAddIns und Ressourcen, Test-/Harness-/Doku-Dateien. Best-effort Parser mit Unsicherheit statt erfundener Semantik; Kommentare/Strings und unvollständiger Code berücksichtigen.
- [x] Exclusions für Build-Artefakte, Cache, node_modules, .git und sensible Daten; Cancellation, Limits, Teilscanstatus und URI-Sicherheit erhalten. Remote/Virtual weiterhin lesend soweit unterstützt, keine neue Schreibzusage.
- [x] Herkunft pro Index-Fakt (Pfad, ggf. Position, Erkennungsmethode); App-Grenzen und doppelte Objekt-IDs sinnvoll je Objektart/App-Kontext prüfen.

**Abnahme/Tests:** flat/modular/hybrid/multi-app, ungültige AL-Datei, Symlink, Scanlimit, große Fixture, Remote-URI; unbekannt bleibt unbekannt; null Schreibzugriffe.

**Stand V2-060 (14.12.2026): Zur Prüfung.** `core/intelligence/`, `analysis/indexProject.ts`; genutzt von Kontext und „Improve“ (der Analyze-Command zeigt weiter die V1-Zusammenfassung). Tests: Parser/Index, Host mit 9.901 Einträgen, Limit und Abbruch. **Offen:** Remote-Provider für den neuen Index nicht eigens getestet. Benutzerabnahme offen.

## V2-061 — Bestandsprojekt verbessern, ohne umzubauen

- [x] Ist-Architektur gegen gewählte Fähigkeiten vergleichen; fehlende Dokumentation, Tests, Harness, Gates und Ressourcen mit Begründung vorschlagen. `preserve` bleibt Default; vorhandene Struktur respektieren.
- [x] Selektive Ergänzung über gemeinsamen GenerationPlan und V2-001. Keine Massenanlage unbenutzter Ordner; keine AL-Dateien verschieben/umbenennen. Bei bestehender Datei expliziten Diff und Zustimmung oder Skip; falls sicherer Update-Writer fehlt, nur Vorschlag/Skip, nicht überschreiben.
- [x] Re-Scan/Refresh unmittelbar vor Apply; geänderte Auswahl oder Bestand erfordern erneute Freigabe.

**Abnahme/Tests:** V1-Projekt, individuell strukturiertes Projekt und manuell bearbeitete Agent-Dateien; idempotente zweite Anwendung; keine stillen Änderungen.

**Stand V2-061 (14.12.2026): Zur Prüfung.** Nachbesserung FIX-12: Befunde mit Begründung und Behebungsweg; Ergänzung additiv, V1-Fixture byteidentisch. Benutzerabnahme offen.

## V2-062 — Architektur wächst mit dem Projekt

- [x] Neue Fähigkeiten/Module erkennen oder manuell hinzufügen (z. B. JS-ControlAddIn nach Projektstart); Delta-Spec, benötigte Ordner, Kontext, Harness und Gate-Ergänzungen vorschlagen.
- [x] Modul-/Abhängigkeitsindex und Dokumentation gezielt aktualisieren, entfernte Fähigkeiten nur als Hinweis (kein automatisches Löschen). Keine unnötige Hintergrundaktivität.

**Abnahme/Tests:** reine AL-App → JS-Hybrid; bestehende Dateien byteidentisch außer ausdrücklich bestätigten Updates; keine doppelte Infrastruktur; Abbruch ohne Änderungen.

**Stand V2-062 (14.12.2026): Zur Prüfung.** `al-agentura.json` und erzeugte Dokumente werden auf Bestätigung aktualisiert (FIX-11/12); abgewählte Fähigkeiten nur als Hinweis. Benutzerabnahme offen.

## V2-070 — Developer Experience: zentraler Einstieg

- [x] Schlanke VS-Code-native Navigation/Commands für Create, Analyze, Setup/Improve, Architecture Preview, Context, Quality Gates und FinOps. Bestehende IDs behalten; package.json, Aktivierung und Titel konsistent. Nicht alle Funktionen in einem überladenen Dashboard.
- [x] Fortschritt, konkrete Fehlermeldungen, Zurück, Abbruch und Wiederaufnahme; Context/Quality-Ausgabe nur wenn relevant. Keine redundanten Popups, ungespeicherten Vorschauen oder künstlichen Reports.
- [x] Multi-Root explizite Zielauswahl; gleichzeitige inkompatible Setup-Abläufe verhindern; Locks bei Fehler, Dispose und Cancel sicher lösen.

**Abnahme/Tests:** normaler Ablauf mit wenigen Schritten, kein hängender Setup-Lock, Tastaturbedienung, Light/Dark, native VS-Code-Integration; alte Commands weiterhin nutzbar.

**Stand V2-070 (14.12.2026): Zur Prüfung.** „AL Agent: Start“, Readiness mit Aktionen, Wiederaufnahme (FIX-14). **Offen:** Tastatur/Themes nicht manuell geprüft. Benutzerabnahme offen.

## V2-071 — Sichere Zusammenarbeit mit Microsoft AL und externen Agents

- [ ] Bestehenden Open-Project-/Microsoft-AL-Ablauf und Host-Regressionen prüfen, insbesondere Trust, Fensterwechsel, Extension-Aktivierung und abgebrochene Wizards. Nicht allein aus lesbarer app.json erfolgreiche AL-Bereitschaft ableiten.
- [x] Optional Agent-Übergabe über Copy/Dateipfad und dokumentierte Adapter; keine versteckte Agent-Steuerung. AL Language fehlt → Scaffold weiterhin möglich; kein falscher Compile-/Publish-Status.

**Abnahme/Tests:** ohne AL Language, mit AL Language soweit verfügbar, Restricted/Trust-Wechsel, Reload, Cancel, erneuter Start; keine doppelten app.json oder verlorenen Fortsetzungszustände.

**Stand V2-071 (14.12.2026): Teilweise, Zur Prüfung.** Kein Aufruf von `AL: Go!` (Nutzerentscheidung); „Complete AL Project“ ergänzt das offene Projekt ([TODO2_FIX](TODO2_FIX.md), FIX-06). Scaffold ohne AL Language, Restricted Mode geprüft. **Offen:** Trust-Wechsel und Reload nicht getestet. Benutzerabnahme offen.

## V2-072 — Performance, UX und Betrieb

- [x] Große Bäume mit lazy/collapsed Darstellung; Scan-/Index-/Kontextarbeit abbrechbar, begrenzte Ressourcen und gezielte Cache-Invalidierung. Messfixture mit 10.000 Einträgen; Baseline/Median/Max und Umgebung dokumentieren, keine willkürlichen Erfolgsmessungen.
- [x] Logs ohne Secrets, personenbezogene Daten und unnötige absolute Pfade; Fehlerdiagnose lokal. Keine Vorschau-Artefakte und kein automatisches Ansammeln großer Reports.
- [x] README/Getting Started mit Schnellstart, komplexem Beispiel, Bestandsupgrade, Tool-Voraussetzungen, Limitierungen und Troubleshooting aktualisieren.

**Abnahme/Tests:** große Fixture bedienbar, Cancel funktioniert, keine Listener-/Panel-Leaks bei Wiederholung; UX-Abnahme im Host.

**Stand V2-072 (14.12.2026): Zur Prüfung.** Messung macOS arm64, VS Code 1.147.0, 9.901 Einträge: Index Median je Lauf 4,2–6,7 s, Maximum 7,4 s; Vorschau 10.000 Einträge 32–41 ms (Fake-DOM, ohne echtes Rendering). Abbruch und Limit getestet; README aktualisiert. **Offen:** UX-Abnahme im Host. Benutzerabnahme offen.

## V2-080 — Migration, Kompatibilität und Sicherheit

- [x] V1-Manifeste/Profile/Commands/Projekte erhalten; versionierte Migration für neue Spec-/Kontext-/Gate-Konfiguration; unbekannte neuere Schemas ablehnen. Kein globaler Migrationszwang beim Aktivieren.
- [x] ADRs, AGENTS.md, KONZEPT.md, Roadmap und Modul-Dokumentation mit V2 abgleichen; alte Historie nicht löschen. V2-Status und V1-Restpunkte getrennt führen.
- [x] Security-Review: URI/Symlink/Traversal, Case-Collision, Stale Plan, Webview CSP/XSS, Nachrichtenauthentizität im Session-Kontext, Trust, Runner-Befehle, Secrets, Cache/Artefakte und Third-party Dependencies.

**Abnahme/Tests:** V1-Fixtures, Downgrade-/Unknown-Schema-Fälle, Restricted Mode, keine Datenkorruption und keine ungefragten Workspace-Schreibzugriffe.

**Stand V2-080 (14.12.2026): Zur Prüfung.** V1-Manifeste/Commands/Tests erhalten, unbekannte Schemas abgelehnt, Security-Review in `docs/security/SECURITY.md`; ADRs, Konzept, AGENTS, Module und Roadmap-Hinweis abgeglichen. Benutzerabnahme offen.

## V2-081 — Vollständige Regression und reale End-to-End-Abnahme

- [x] Vorhandene Unit-/Integration-/Host-Suites erweitern; `npm run compile`, `npm test`, `npm run test:host`, `npm run test:restricted`, `npm run test:installed`, `npm run verify`, `npm run audit` und relevante Package-/Release-Checks gemäß vorhandener Scripts ausführen. Script-Voraussetzungen vorher prüfen.
- [x] E2E-Fälle: einfache AL-App, hybride Billing-Struktur, JS-ControlAddIn, Test-App/Harness, Multi-App, V1-Bestandsprojekt, Konflikt, Abbruch, Save All, Wiederholung, Restricted, fehlende Tools. Tests auf macOS und Windows soweit Umgebung verfügbar; Plattformlücken explizit melden.
- [x] Nachweise mit Datum, Toolversionen, Exitcodes und reproduzierbarem Ablauf. Keine Screenshots/Logs mit Secrets, keine großen Smoke-Artefakte im Repo.

**Abnahme:** alle relevanten Pflichtprüfungen erfolgreich oder Release blockiert; manuelle Nutzerprüfung der Vorschau und Struktur erfolgt; offene Einschränkungen klar.

**Stand V2-081 (14.12.2026): Zur Prüfung.** Nach der Nachbesserung: `npm run verify` Exitcode 0, 141/141 Unit; Testmatrix mit 18 Fällen in [TODO2_FIX.md](TODO2_FIX.md). **Plattformlücken:** nur macOS arm64; kein Windows/Linux, kein echter BC-Client, keine AL-Tests. Manuelle Nutzerprüfung offen. Benutzerabnahme offen.

## V2-082 — Marketplace Release 2.0.0

- [ ] Erst nach erfüllten Gates Manifest-/Lockfile-Version auf 2.0.0 synchronisieren, Beschreibung/Keywords/CHANGELOG/README und echte Screenshots aktualisieren. Publisher `SamerDadah` und Extension-ID unverändert.
- [x] VSIX mit bestehendem `npm run package` erstellen, `npm run test:package` und `npm run release:check` nach Script-Vertrag prüfen. Paketinhalt kontrollieren: benötigte Runtime-Templates/Webview-Assets/Compiled JS enthalten; keine node_modules-Devlast, privaten Daten, Smoke-Profile, alten VSIX oder Artefakte.
- [x] Installierte VSIX in isoliertem Profil prüfen; Upgrade von 1.0.4, Commands, Create/Setup/Preview und kein Dirty-Preview-Tab nach Save All. Marketplace-Publish ausschließlich nach ausdrücklicher Nutzerfreigabe.

**Abnahme:** installierbare, geprüfte 2.0.0 VSIX; Release-Nachweise und bekannte Grenzen dokumentiert; Nutzerabnahme separat.

**Stand V2-082 (14.12.2026): Teilweise, Zur Prüfung.** Version 2.0.0, Beschreibung, Keywords, CHANGELOG und README synchron; VSIX geprüft; Installiert-Suite und isoliertes Upgrade von 1.0.4 bestanden. **Offen:** neue Screenshots (die vorhandenen zeigen die alte Vorschau). Nichts veröffentlicht. Benutzerabnahme offen.

## V2-083 — Regression: Oberfläche fehlt nach Update (2.0.1)

**Status:** Erledigt · Vom Benutzer abgenommen am 17.12.2026; ausgeliefert als Version 2.0.1.

- [x] Ursache belegt: Ein Teststand mit der Nummer 2.0.0 (14.12., ohne `viewsContainers`/`views`/`menus`) blieb als Ordner `samerdadah.al-agentura-2.0.0` liegen. Die Marketplace-Installation derselben Nummer verwendete ihn weiter. In isoliertem Profil nachgestellt (1.0.4 + Altordner → Update meldet Erfolg, UI fehlt).
- [x] Version 2.0.1; `check-vsix` vergleicht `engines`, `contributes`, `activationEvents`, `capabilities` und referenzierte Symbole; Release-Anleitung und Changelog ergänzt.
- [x] Tests (macOS arm64, VS Code 1.147.0): 152/152 Unit; Host all/restricted/installed und `test:package` bestanden. Isolierte Profile: defekter Zustand → 2.0.1 samt Neustart, Neuinstallation, Update von 1.0.4 und 2.0.0: Container und View vorhanden, Einstellung erhalten.
- [x] `npm audit`: `semver` 7.8.5 → 7.8.6 (nur Lockfile, mit Freigabe des Nutzers am 16.12.2026); `npm run verify` vollständig bestanden, einschließlich `release:check`.
- [x] Benutzerabnahme (17.12.2026).
- [ ] Windows/Linux nicht geprüft. Noch nicht veröffentlicht.

## V2-084 — Integrierte Ticketverwaltung (Zielversion 2.1.0)

**Status:** Erledigt · Vom Benutzer abgenommen am 17.12.2026; ausgeliefert als Version 2.0.1 · **Priorität:** Normal · **Abhängigkeiten:** V2-083
**Erstellt am:** 16.12.2026 · **Zuletzt geändert:** 17.12.2026

Auftrag: Ticketformular und -übersicht im bestehenden Panel; Nummer, Metadaten, Test- und Abnahmelisten automatisch; Markdown als einzige Datenquelle (Anforderungen 3.1–3.18, Tests 7, Abnahme 8 des Auftrags).

### Implementierungsnachweis
- [x] Funktionen: New Ticket (ein Formular), Local/External, Duplikatprüfung, Übersicht mit Suche/Filtern/Fortschritt, Bearbeiten, Vorschau, Dateibeobachtung, Befehle und Einstellungen.
- [x] Neu: `src/core/tickets/`, `src/core/ui/tickets.ts`, `src/commands/tickets.ts`, `src/generation/ticketFile.ts`, `src/workspace/ticketProject.ts`, `tests/tickets.test.cjs`, `tests/host/tickets.cjs`, ADR 0010, `docs/modules/Tickets.md`.
- [x] Geändert: Seitenmodell/Protokoll/Client/CSS, Startseite, Panel, Kontextpaket/Drift/Handoff (eingestellte Ticketdatei), Projektindizierung (Duplikate), Manifest, README, Changelog, Sicherheit.
- [x] Wiederverwendet: Cockpit, Seitenmodell, Nachrichtenprotokoll, `readProjectText`, Spezifikation (`affix`).
- [x] Entscheidungen und Ticketstruktur: ADR 0010.
- [x] Tests (macOS arm64, VS Code 1.147.0): 169/169 Unit; Host all/restricted/installed; `test:package` (153 Dateien). Client in Headless Chrome: Hell/Dunkel, 300 px, Wachsen, Fokus, Cmd+Enter, Zurücksetzen, Tab-Reihenfolge.
- [x] Installiertes VSIX in isolierten Profilen: Neuinstallation, Update von Marketplace 2.0.0, Neustart; Views und Befehle registriert. Multi-Root einmalig geprüft (nicht Teil der Testsuite).
- [x] Sicherheit: nur `.md` im Projekt, keine Verknüpfungen, kein Schreiben bei ungespeicherten Änderungen; siehe `docs/security/SECURITY.md`.

### Bekannte Einschränkungen und offene Punkte
- [x] `npm audit`: `semver` 7.8.5 → 7.8.6 (nur Lockfile, mit Freigabe des Nutzers am 16.12.2026); `npm run verify` vollständig bestanden, einschließlich `release:check`.
- [ ] Sichtprüfung in echtem VS Code (auch Hochkontrast) durch den Projektverantwortlichen.
- [ ] Windows und Linux nicht geprüft.
- [ ] Nach externen Nummern zählt der lokale Modus ab der höchsten weiter (nach AL-4821 folgt AL-4822).
- [ ] Duplikate sind kein Quality Gate des Projekt-Harness; die Projektindizierung liest die eingestellte Datei, nicht die Panelauswahl.
- [ ] „Nicht anwendbar: Grund“ wird als Text erfasst, ohne eigenes Bedienelement.
- [x] README mit eigener Animation zur Ticketverwaltung (17.12.2026).
- [x] Benutzerabnahme (17.12.2026). Noch nicht veröffentlicht.

## V2-085 — Ticketmanagement und bidirektionale Synchronisierung (Zielversion 2.1.0)

**Status:** Erledigt · Vom Benutzer abgenommen am 17.12.2026; ausgeliefert als Version 2.0.1 · **Priorität:** Normal · **Abhängigkeiten:** V2-084
**Erstellt am:** 16.12.2026 · **Zuletzt geändert:** 17.12.2026

Auftrag: V2-084 gegen den Quellcode abgleichen und nur Fehlendes ergänzen: Details per Klick, direktes Abhaken und Speichern, Synchronisierung in beide Richtungen, Konfliktbehandlung.

### Implementierungsnachweis
- [x] Aus V2-084 vorhanden: Liste, Suche, Filter, Fortschritt, Bearbeitungsformular mit Auswahlfeldern, Dateibeobachtung der Liste, Schreibschutz, Absprung in die Datei.
- [x] Neu: Detailansicht per Klick; Checkboxen, Status, Priorität sofort gespeichert; Details und Formular folgen externen Änderungen; Zusammenführen je Feld mit Konfliktanzeige; Entwürfe beim Bearbeiten; Warnung und Schreibsperre bei offenem Codeblock.
- [x] Dateien: neu `src/core/tickets/view.ts`, `merge.ts`; geändert `edit.ts`, `core/ui/{model,protocol,tickets}.ts`, `commands/tickets.ts`, `resources/webview/*`, Tests, README, Changelog, ADR 0010, Modul Tickets.
- [x] Entscheidungen: ADR 0010, Ergänzung V2-085. Die Zeilen-Schaltflächen der Liste entfielen zugunsten des Zeilenklicks.
- [x] Tests (macOS arm64, VS Code 1.147.0): 173/173 Unit; Host all/restricted/installed mit Synchronisierung, Konflikt, Entwurf, neuem/entferntem Ticket, offenem Codeblock, Schreibfehler. Headless Chrome: Details und Liste hell/dunkel, 300 px, Klick auf Zeile/Checkbox/Status.
- [x] VSIX: `test:package` (155 Dateien); Neuinstallation und Update von Marketplace 2.0.0 samt Neustart in isolierten Profilen.

### Bekannte Einschränkungen und offene Punkte
- [x] `npm audit`: `semver` 7.8.5 → 7.8.6 (nur Lockfile, mit Freigabe des Nutzers am 16.12.2026); `npm run verify` vollständig bestanden, einschließlich `release:check`.
- [ ] Sichtprüfung in echtem VS Code (auch Hochkontrast), Windows und Linux offen.
- [ ] Entwürfe gelten nur bis zum Schließen des Fensters.
- [ ] Zwischen letzter Prüfung und Schreiben bleibt ein kleines Zeitfenster (`workspace.fs` ohne atomaren Vergleich).
- [ ] Dateisysteme ohne Änderungsereignisse (manche virtuellen): „Aktualisieren“ bleibt als Schaltfläche.
- [x] Benutzerabnahme (17.12.2026). Noch nicht veröffentlicht.

## V2-086 — Ticketverwaltung: Monorepo, Agentenformat, Listenfilter (2.1.1)

**Status:** Erledigt · Vom Benutzer abgenommen am 17.12.2026; ausgeliefert als Version 2.0.1 · Rückmeldung zur Erprobung von V2-084/085

- [x] Alle `TODO*.md` in Unterordnern finden, Auswahl nach Ordner und Datei; Projekte ohne Liste anbieten (Host-Test Monorepo).
- [x] Ticketformat für Agenten: Kommentar in neuen Dateien, Abschnitt in erzeugter `AGENTS.md`, Anhängen an vorhandene `AGENTS.md` nach Vorschau (Unit- und Host-Test).
- [x] Unbekannte Abschnitte bleiben in den Details sichtbar; Abschnittstitel farbig (Headless-Chrome, hell/dunkel). Rückmeldung Benutzer: Linie links entfernt (2.1.2).
- [x] Liste mit Spalten inklusive Priorität; Filter *Erstellt* und *Bearbeitet* mit Kalenderfeldern (Unit-, Host- und Darstellungstest).
- [x] Abnahme durch den Benutzer (17.12.2026).
- [ ] Kalenderauswahl und Hochkontrast nicht eigens belegt.
- [ ] Windows/Linux: nicht geprüft.

Die oben genannten Zwischennummern 2.1.0–2.1.2 waren lokale Teststände; veröffentlicht wird der Gesamtstand als 2.0.1.

## Globale Definition of Done

- [x] Architektur für jedes gewählte Feature bedarfsgerecht; keine künstlichen Objektordner, kein manueller Nachbereinigungsbedarf in den Referenzfällen. _(nachgebessert, siehe TODO2_FIX.md)_
- [x] Vorschau entspricht realem GenerationPlan; keine Untitled-/Dirty-/Git-Artefakte; Cancel und Stale Plan sicher.
- [x] Kontextpakete selektiv und nachweisbar, Harness reproduzierbar, Quality Gates ehrlich, FinOps transparent, Bestandsanalyse evidenzbasiert.
- [x] Verbindliches ControlAddIn-Regelprofil automatisch in Agent-Dokumentation und relevante Quality Gates integriert; V2-023 erfüllt.
- [x] Kein Verlust bestehender Funktionalität, keine unbestätigte Änderung bestehender Dateien, keine automatische KI-/Cloud-/BC-Kosten oder Veröffentlichungen.
- [ ] Alle Ticket-Nachweise, Doku, reale Tests und Release-Paket vorhanden; Benutzerabnahme dokumentiert.

Abgehakt = technisch belegt (V2-Referenzfälle; seit der Nachbesserung gilt das auch für Standard und Modular). Offen bleibt die Benutzerabnahme samt der je Ticket genannten Restpunkte.

## Startauftrag für Codex

Lies AGENTS.md, TODO2.md und die relevanten V1-Quellen. Starte mit V2-000, danach V2-001 als erstes produktives Bugfix-Ticket. Arbeite die festgelegte Reihenfolge iterativ ab, halte nach jedem Teilpunkt den Stand in TODO2.md fest, führe passende Tests wirklich aus und sichere bestehende Funktionen. Keine neue Konzeptphase, keine pauschale Neuimplementierung, keine simulierten Erfolge. Bei fehlender Umgebung oder Sicherheitskonflikt den konkreten Blocker und die verbleibenden Prüfungen dokumentieren. Erst nach vollständiger technischer Prüfung zur Nutzerabnahme vorlegen.
