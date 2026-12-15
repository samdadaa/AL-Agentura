# Modul UI (Cockpit)

| Pfad | Aufgabe |
|---|---|
| `src/core/ui/model.ts` | Seitenmodell (`Page`, `Block`, `Action`, `Step`, `ClientEvent`) |
| `src/core/ui/protocol.ts` | Validierung jeder Client-Nachricht gegen die angezeigte Seite |
| `src/core/ui/shell.ts` | HTML-Hülle mit CSP, Nonce, Sitzungstoken |
| `src/core/ui/home.ts` | Seite der Sidebar „Übersicht“, Zuordnung Karte → Befehl |
| `src/core/ui/setup.ts`, `improve.ts`, `specEdit.ts` | Reducer und Seiten für „Projekt ergänzen“ und „Projekt verbessern“ |
| `src/core/ui/pages.ts` | Seiten für Readiness, Quality Gates, Kontextpaket, Kontextstand |
| `src/ui/cockpit/panel.ts` | `Cockpit`: ein Panel im Editorbereich, Ereigniswarteschlange, `Flow`-Schnittstelle |
| `src/ui/cockpit/sidebar.ts` | `HomeView`: Sidebar-Ansicht, Status ohne Rückfragen, Aktualisierung bei Änderungen |
| `resources/webview/cockpit.js`, `.css` | statischer Client (nur Textknoten), Theme-Variablen, responsiv, Kontrastmodus |
| `src/commands/*` | Flows, die Effekte ausführen (Plan, Schreiben, Befehle) |

## Bedienung
- **Seitenleiste:** Symbol „AL Agentura“ in der Activity Bar. **AL Agent: Start** öffnet sie.
- **Projekt ergänzen:** Projektart → (Module → Objekttypen → Fähigkeiten → Projektaufnahme) → (Test-App) → Vorschau → Ausführen → Ergebnis. Zurück ist jederzeit möglich, vorwärts nur über „Weiter“ nach Prüfung des Schritts. Ein unvollständiger angepasster Entwurf wird beim nächsten Start angeboten.
- **Projekt verbessern:** Befund → Auswahl (Fähigkeiten, Agent-Adapter, neue Module) → Vorschau → Ausführen → Folgeschritte (Vergleich abweichender Dateien, `al-agentura.json` aktualisieren, Kontextstand).
- **Quality Gates / Readiness / Kontext:** je ein Ablauf im selben Panel.

## Regeln für Erweiterungen
Neue Abläufe implementieren `Flow` und liefern `Page`-Modelle; Eingabe-IDs müssen auf der Seite stehen, sonst weist das Protokoll sie ab. Keine HTML-Erzeugung im Host, keine Dateischreiblogik in `commands/` oder `ui/`.
