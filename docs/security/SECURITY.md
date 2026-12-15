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
| Vorschau-Webview | CSP `default-src 'none'` mit Nonce, keine lokalen Ressourcen, Text nur über DOM-Textknoten, Nachrichten an Session gebunden, nur Bestätigen/Abbrechen | – |
| Spezifikation/Import | Schema 1, unbekannte Felder/Versionen abgelehnt, Größen-/Tiefenlimits, Pfad-, Case- und Zyklusprüfung | – |
| Writer | Neuanlage und additive Ergänzung ohne Überschreiben; AL-Quellen nur beim Abschluss eines frisch erzeugten Projekts | TOCTOU zwischen Prüfung und Kopie wie in V1 |
| Dokument-Updates | nur unveränderte erzeugte Dateien, markierter AGENTS-Abschnitt, auf Rückfrage `al-agentura.json`; Auswahl, Bestätigung, Vergleich mit Vorschau, Link-Prüfung, Protokoll | Schreiben direkt per `writeFile`, Änderung zwischen Vergleich und Schreiben nicht ausgeschlossen |
| AL-Projekt ergänzen | nur auf Aufruf, nur fehlende Dateien nach Vorschau; `app.json`/`launch.json` unverändert; AL Language wird nur auf Klick installiert | Start von `AL: Go!` bleibt beim Nutzer |
| Werkzeugerkennung | nur Umgebung und übliche Installationsorte; relative PATH-Einträge und Programme im Projekt ignoriert | Wer die Umgebungsvariablen setzt, bestimmt die Werkzeuge |
| Gate-Ausführung | nur Trusted Workspace, modale Befehlsliste, `shell: false`, mitgelieferter Runner, Konfigurations-Hash, Programm-Allowlist | Bestätigte `node`-Skripte sind beliebiger Projektcode; die Allowlist stammt aus dem Projekt; sehr lange Listen kann der Dialog kürzen; Umgebungsvariablen sind für Befehle sichtbar |
| Nachweise/Logs | gekürzt, Muster für Secrets und absolute Pfade bereinigt, Symlink-Ziele abgelehnt | Musterbasierte Bereinigung ist nicht vollständig |
| Kontextpakete | nur bekannte Doku-Dateien eingebettet, Quellen nur als Pfad, verlinkte Ordner abgelehnt, Geheimnisverdacht ausgelassen | Zwischenablage liegt außerhalb der Extension |
| FinOps | lokal (globalState), abschaltbar, löschbar, keine Übertragung | – |
| Abhängigkeiten | keine Runtime-Abhängigkeiten | Entwicklungswerkzeuge per `npm audit` |
