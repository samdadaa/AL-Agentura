# TODO_UI – Eigene Oberfläche für AL Agentura

Auftrag: UI/UX-Redesign „eigener Bereich in VS Code“ statt Quick-Pick-/Popup-Ketten. Die Fachlogik (Plan, Readiness, Improve, Kontext, Gates) bleibt; nur Bedienung und Anzeige wechseln. FinOps entfällt (bewusst entfernt, siehe `TODO2_FIX.md`).

Status-Legende: Implementiert ≠ getestet ≠ abgenommen. „Erledigt“ setzt der Nutzer nach Abnahme.

## Befund der alten Bedienung (Analyse)
- Konfiguration des Projekts: bis zu 15 aufeinanderfolgende Quick Picks/Eingabefelder (Profil, Module, Architektur-Hub mit 10 Unterdialogen, Test-App-Publisher, ID von/bis), Fortschritt und Gewähltes nicht sichtbar, Escape verwirft still.
- Vorschau öffnet ein eigenes temporäres Webview-Tab; Ergebnisse (Readiness, Befund, Kontext, Drift) je ein weiteres statisches Tab plus anschließender Quick Pick; Gates: modaler Dialog plus Quick-Pick-Liste.
- Kein Einstiegspunkt außer Command Palette und einem Quick Pick „Start“.

## Zielarchitektur
- Activity-Bar-Container „AL Agentura“ mit Symbol und Sidebar-Ansicht **Übersicht** (Status, nächster Schritt, Aktionskarten).
- Ein Arbeitsbereichs-Panel (Webview im Editorbereich) für Abläufe: Stepper-Konfiguration, Vorschau als Baum, Ergebnisse.
- Serverseitig getriebene Seiten: der Host liefert ein JSON-Seitenmodell, ein statisches Client-Skript rendert es (nur Textknoten, strenge CSP), alle Eingaben werden im Host gegen die aktuelle Seite validiert. Fachlogik bleibt in `core/`, `generation/`, `analysis/` unverändert.

## Aufgaben
Legende: **Impl.** umgesetzt · **Test** automatisiert geprüft · **Abnahme** durch Nutzer (offen für alle).

- [x] UI-01 Seitenmodell und Nachrichtenprotokoll (rein): `src/core/ui/model.ts`, `protocol.ts`, `shell.ts`. Impl. ja. Test: `tests/ui.test.cjs` (Protokoll, Startseite, Shell/CSP).
- [x] UI-02 Client, Symbol, Stile: `resources/webview/cockpit.js|css`, `resources/icons/agentura.svg`. Impl. ja. Test: Syntaxprüfung, Renderprüfung in Headless Chrome (Sichtprüfung der Screenshots für Startseite, Setup-Schritt, Baumvorschau; Breite 300 px bricht um). Kein automatisierter Browser-Test im Repository.
- [x] UI-03 Host: Activity-Bar-Container, Sidebar „Übersicht“, Panel, Aktivierung, Workspace Trust: `src/ui/cockpit/`, `package.json`. Impl. ja. Test: `tests/commands.test.cjs` (Aktivierung/Entsorgung), Host `preview.cjs` (echtes Panel: ein Tab, Ersetzen, keine ungespeicherten Dokumente, Sidebar öffnen).
- [x] UI-04 Seiten Readiness, Quality Gates (Bestätigung im Panel), Kontextpaket (Mehrfachauswahl), Kontextstand: `core/ui/pages.ts`, `commands/{readiness,qualityGates,context}.ts`. Impl. ja. Test: Host `v2-commands.cjs` über Panel-Treiber (Kontext für 1 und 2 Tickets, Drift, Gates abgelehnt/ausgeführt mit echtem Runner), Restricted-Host (Gates gesperrt).
- [x] UI-05 Projekt ergänzen als Stepper: `core/ui/setup.ts`, `specEdit.ts`, `commands/completeProject.ts`. Impl. ja. Test: `tests/ui-flows.test.cjs` (Schritte je Projektart, Weiter-Sperren, Vorschau/Ausführen nur mit Plan, Seiten gegen Protokoll), Host `al-completion.cjs` (bereits erfasstes Projekt: Vorschau → Ausführen über Panel).
- [x] UI-06 Projekt verbessern als Stepper: `core/ui/improve.ts`, `commands/improveProject.ts`. Impl. ja. Test: `ui-flows.test.cjs`, Host `v2-commands.cjs` (Vorschau schreibt nichts, Ausführen, Wiederholung deaktiviert „Ausführen“).
- [x] UI-07 Alte Quick-Pick-/Vorschau-Abläufe entfernt (`architectureWizard`, `alPrompts`, `planPreview`, `reportView`, `core/preview/html|report`, Vergleichs-Quick-Pick); Befehle öffnen die neue Oberfläche; Host-Tests auf Panel-Treiber umgestellt; die Host-Tests lassen Quick Pick und Eingabefeld bewusst fehlschlagen.
- [x] UI-08 Dokumentation: ADR 0009, `docs/modules/UI.md`, Architektur, Sicherheit, README, Changelog.

## Auslassungen und Abweichungen
- FinOps-Karte entfällt (Funktion entfernt).
- Quality-Gates-Bestätigung ist ein Schritt im Panel statt eines modalen Dialogs (Ticket verlangt keine Popup-Ketten); Befehlsliste und Vertrauenshinweis bleiben sichtbar, Ausführung erst nach „Ausführen“. Sicherheitsdokument angepasst.
- Die Modal-Abfrage zum Installieren von AL Language bleibt (Systemeingriff, bewusst als Dialog).
- Ein Wizard-Entwurf wird ohne Rückfrage wiederaufgenommen und kann im Panel verworfen werden.

## Offen
- Benutzerabnahme: visuelle Prüfung im Extension Development Host und mit installierter VSIX (Seitenleiste, Stepper, Vorschau, Hell-/Dunkelthema, Hochkontrast, schmale Seitenleiste).
- Keine Screenshots in README (Aufnahmen aus dem echten VS Code stehen aus).
- Keine Commits, kein Push, keine Marketplace-Veröffentlichung ohne ausdrückliche Freigabe.
