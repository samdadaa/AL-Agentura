# ADR 0009 – Eigene Oberfläche („Cockpit“) statt Quick-Pick-Ketten

**Status:** umgesetzt, zur Prüfung (Benutzerabnahme offen).

## Kontext
Die Bedienung bestand aus bis zu 15 aufeinanderfolgenden Quick Picks/Eingabefeldern, einem Vorschau-Tab, je einem statischen Ergebnis-Tab und modalen Dialogen. Gewähltes und Fortschritt waren nicht sichtbar, Escape verwarf still, Ergebnisse waren nach dem Schließen weg. Einstieg gab es nur über die Befehlspalette.

## Entscheidung
1. **Activity-Bar-Container „AL Agentura“** mit der Webview-Ansicht **Übersicht** (`alAgentura.home`): Status des Ordners, nächster Schritt, eine Karte je Aufgabe. Karten starten nur die vorhandenen Befehle; ohne Projekt oder im eingeschränkten Modus sind sie mit Begründung deaktiviert.
2. **Ein Arbeitsbereichs-Panel** (`alAgentura.cockpit`, Editorbereich) für alle Abläufe. Ein neuer Ablauf ersetzt den vorherigen im selben Tab. Solange ein Ablauf schreibt oder prüft (`busy()`), wird er nicht ersetzt.
3. **Seitenmodell statt HTML aus dem Host.** Der Host erzeugt ein JSON-`Page`-Modell (`core/ui/model.ts`: Text, Hinweis, Chips, Auswahl, Mehrfachauswahl, Feld, Fakten, Tabelle, Liste, Baum, Code, Gruppe, Karten; Aktionen; Schritte; Busy). Ein statisches Skript (`resources/webview/cockpit.js`) rendert es ausschließlich über Textknoten und patcht den DOM an Ort und Stelle (Fokus, Cursor und Auswahl bleiben erhalten).
4. **Reine Ablauflogik.** Setup und Improve sind Reducer `(state, env, event) → {state, effect}` in `core/ui/` ohne VS-Code-Abhängigkeit. Die Flows in `commands/` führen nur die Effekte aus (Plan berechnen, bestätigt schreiben, Befehle starten). Dateischreiben bleibt in `generation/`.
5. **Schreiben erst im letzten Schritt.** „Fehlende Dateien anlegen“ nutzt den angezeigten Plan, `applyExistingProject(plan, true, refresh)` vergleicht ihn vor dem Schreiben mit dem frischen Stand (Stale-Prüfung). Vorschau und Auswahl schreiben nichts.
6. **Quality Gates:** Die Bestätigung ist ein eigener Schritt im Panel, der die Projektbefehle auflistet und den Vertrauenshinweis zeigt. Es läuft nichts vor der Aktion „Ausführen“. Im eingeschränkten Modus öffnet sich nichts (Prüfung vor dem Öffnen).
7. **Entfernt:** Quick-Pick-Architekturdialog (`architectureWizard`, `alPrompts`), Vorschau-Webview (`planPreview`, `core/preview/html`), statische Berichts-Tabs (`reportView`, `core/preview/report`), Vergleichs-Quick-Pick. Der Baum-ViewModel (`core/preview/tree`) bleibt.
8. **FinOps** ist nicht Teil der Oberfläche (bewusst entfernt).

## Alternativen
- *VS-Code-TreeView plus Quick Picks:* kein Stepper, keine Eingabeformulare, Zustand nicht sichtbar.
- *Webview mit HTML aus dem Host je Seite:* größere Angriffsfläche (Escaping je Block), schwer testbar. Das JSON-Modell lässt sich ohne Browser testen und gegen das Protokoll prüfen.
- *UI-Framework (React u. a.):* neue Abhängigkeiten und Build-Schritt; AGENTS.md verbietet ungefragte Abhängigkeiten.

## Konsequenzen
- Jede Eingabe wird im Host gegen die aktuell angezeigte Seite validiert (`core/ui/protocol.ts`): Sitzungstoken, bekannte IDs, nicht deaktivierte Optionen, Teilmenge bei Mehrfachauswahl, Feldlänge ≤ 8000 ohne Steuerzeichen, nichts während `busy`.
- CSP: `default-src 'none'`, Skript nur mit Nonce, Stil und Bilder nur aus `resources/webview`, keine Inline-Styles; `localResourceRoots` ist `resources/webview`.
- Ausnahmetexte gelangen nicht in die Oberfläche (nur eine allgemeine Meldung).
- Die Befehle bleiben bestehen und liefern weiterhin ihre Ergebnisse; Host-Tests steuern das Panel über einen Treiber (`tests/host/cockpit-driver.cjs`).

## Migrationsfolgen
Keine Dateiformate geändert. Entwurf (`DRAFT_KEY`) und Kontextpaket-Fingerabdrücke bleiben kompatibel. Die Setup-Sperre wird im Panel-Ablauf nicht mehr gebraucht, weil nur ein Ablauf gleichzeitig offen ist.

## Testauswirkung
`tests/ui.test.cjs` (Protokoll, Startseite, Shell/CSP), `tests/ui-flows.test.cjs` (Setup- und Improve-Reducer, Seiten gegen Protokoll), Host-Tests über das echte Panel (`preview.cjs`, `v2-commands.cjs`, `al-completion.cjs`).
