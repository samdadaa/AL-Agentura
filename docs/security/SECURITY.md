# Security Baseline
## Vertrauensgrenzen
Nutzer-Workspace, importierte Templates und `app.json` sind Eingaben und nicht vertrauenswürdig. Extension-Code ist vertrauenswürdige Implementierung, aber niemals automatisch zum Ausführen fremder Inhalte berechtigt.

## Mindestregeln
- Kein Ausführen von Code aus Vorlagen, Projekten oder hochgeladenen Markdown-Dateien.
- Relative Pfade validieren; absolute Pfade, Traversal, Symlink-Ausbrüche, NUL und unzulässige Namen abweisen.
- Schreibziel mit ausgewählter Root-URI und Workspace-Filesystem prüfen.
- Kein unbestätigtes Überschreiben, Löschen, Verschieben.
- `app.json` nicht zerstören; defekte JSON-Eingaben als Fehler behandeln.
- Geheimnisse nicht in `launch.json`, generierte Docs, Logs oder ZIPs schreiben.
- In Workspace Trust eingeschränkte Modi respektieren.
- Vorlagenimport (später) auf Dateigröße, Dateityp, Pfade und unerwünschte Platzhalter prüfen.
- Keine versteckte Telemetrie und keine Netzwerkanfragen im Kernablauf.

## Negative Tests
`../quality/TEST_STRATEGY.md` und Tickets EXT-002, EXT-009, EXT-011.


## V1 — Restricted Mode und Release-Werkzeuge
Das Manifest deklariert eingeschränkte Unterstützung untrusted Workspaces. Microsoft-Projektbefehle und der manuelle AL-Integrationstest werden vor Extension-Aktivierung blockiert, solange `workspace.isTrusted === false`. Eigene Analyse/Planung und bestätigte lokale Textvorlagen führen keinen Workspace-Code aus. Der echte Host prüft diese Trennung.

Die Extension hat keine Runtime-Abhängigkeiten. Entwicklungswerkzeuge werden per Lockfile festgeschrieben und mit `npm audit` geprüft. vsce 4.1.0 verwendet ein auf diesen Build beschränktes minimatch-Override 11.0.13 (zuvor 11.0.1; behebt GHSA-g3hv-75wg-m249, GHSA-cf2h-pxjq-68xw, GHSA-c859-jr93-m5j4). Audit ist eine Momentaufnahme; vor Veröffentlichung erneut ausführen. Download-/Test-/Paketierungswerkzeuge unter `scripts/` werden nicht mit ausgeliefert. Das CI-Workflow enthält keinen Veröffentlichungs- oder Credential-Schritt.

## V2 (Review 14.12.2026)
| Bereich | Maßnahme | Rest-Risiko |
|---|---|---|
| Cockpit-Webviews (Sidebar und Panel, ADR 0009) | CSP `default-src 'none'`, Skript nur mit Nonce, Stil/Bild/Schrift nur aus `resources/webview` (`localResourceRoots`), keine Inline-Styles; Host sendet ein JSON-Seitenmodell, der Client erzeugt nur Textknoten (kein `innerHTML`); jede Nachricht trägt das Sitzungstoken und wird gegen die angezeigte Seite geprüft (bekannte IDs, nicht deaktivierte Optionen, Teilmenge, Feld ≤ 8000 Zeichen (Ticketfelder ≤ 60000) ohne Steuerzeichen, nichts während `busy`); Ausnahmetexte erreichen die Oberfläche nicht; Schreiben nur über die bestätigte Aktion „Fehlende Dateien anlegen“ mit Stale-Prüfung | Der Host vertraut dem eigenen mitgelieferten Skript |
| Spezifikation/Import | Schema 1, unbekannte Felder/Versionen abgelehnt, Größen-/Tiefenlimits, Pfad-, Case- und Zyklusprüfung | – |
| Ticketdatei (ADR 0010) | nur `.md` innerhalb des Projekts, keine Verknüpfungen, ≤ 4 MiB, strenges UTF-8; Anhängen bzw. Ersetzen genau eines Tickets; Abbruch bei ungespeicherten Editoränderungen oder geändertem Ticket; Schreiber je Fenster nacheinander; Freitext kann keine Überschriften erzeugen | Zwischen letzter Prüfung und `writeFile` kann ein anderes Programm schreiben |
| Writer | Neuanlage und additive Ergänzung ohne Überschreiben; AL-Quellen nur beim Abschluss eines frisch erzeugten Projekts | TOCTOU zwischen Prüfung und Kopie wie in V1 |
| Dokument-Updates | nur unveränderte erzeugte Dateien, markierter AGENTS-Abschnitt, auf Rückfrage `al-agentura.json`; Auswahl, Bestätigung, Vergleich mit Vorschau, Link-Prüfung, Protokoll | Schreiben direkt per `writeFile`, Änderung zwischen Vergleich und Schreiben nicht ausgeschlossen |
| AL-Projekt ergänzen | nur auf Aufruf, nur fehlende Dateien nach Vorschau; `app.json`/`launch.json` unverändert; AL Language wird nur auf Klick installiert | Start von `AL: Go!` bleibt beim Nutzer |
| Werkzeugerkennung | nur Umgebung und übliche Installationsorte; relative PATH-Einträge und Programme im Projekt ignoriert | Wer die Umgebungsvariablen setzt, bestimmt die Werkzeuge |
| Gate-Ausführung | nur Trusted Workspace (Prüfung vor dem Öffnen des Panels), Bestätigungsschritt im Panel mit Befehlsliste und Vertrauenshinweis, Ausführung erst nach der Aktion „Ausführen“, `shell: false`, mitgelieferter Runner, Konfigurations-Hash, Programm-Allowlist | Bestätigte `node`-Skripte sind beliebiger Projektcode; die Allowlist stammt aus dem Projekt; sehr lange Listen zeigt der Bestätigungsschritt vollständig, der Nutzer muss sie lesen; Umgebungsvariablen sind für Befehle sichtbar |
| Nachweise/Logs | gekürzt, Muster für Secrets und absolute Pfade bereinigt, Symlink-Ziele abgelehnt | Musterbasierte Bereinigung ist nicht vollständig |
| Kontextpakete | nur bekannte Doku-Dateien eingebettet, Quellen nur als Pfad, verlinkte Ordner abgelehnt, Geheimnisverdacht ausgelassen | Zwischenablage liegt außerhalb der Extension |
| Abhängigkeiten | keine Runtime-Abhängigkeiten | Entwicklungswerkzeuge per `npm audit` |

## Agent Dispatch (17.12.2026)
- Nur auf Klick und nur in vertrauenswürdigen Workspaces wird ein Prompt an eine installierte Agent-Extension gegeben; diese sendet ihn an ihren Anbieter.
- Der Prompt enthält Tickettext, Dokumentpfade und Analysehinweise. Er wird nicht protokolliert; Fehlermeldungen der Agenten werden nicht durchgereicht.
- Berechtigungsabfragen der Agenten bleiben unberührt. Die Extension vergibt keine Rechte.
- Tickettext ist Eingabe für einen Agenten: fremde Tickets vor dem Senden lesen.
