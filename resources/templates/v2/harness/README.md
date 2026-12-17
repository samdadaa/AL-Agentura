# Harness

Voraussetzung: Node.js 20 oder neuer. Konfiguration: `harness.config.json` (Vertragsversion 1).

```text
node harness/run.mjs --list              Gates anzeigen
node harness/run.mjs --evidence          alle Gates, Nachweis nach harness/evidence/latest.json
node harness/run.mjs --gate bridge       gezielt wiederholen (Gesamtstatus bleibt unvollständig)
node harness/run.mjs --automated         ohne manuelle Gates (CI)
node harness/run.mjs --status            ist der letzte Nachweis noch aktuell?
```

Exitcodes: 0 alle Pflichtgates bestanden · 1 fehlgeschlagen · 2 blockiert/unvollständig · 3 abgebrochen · 4 Konfigurationsfehler.

Befehle laufen ohne Shell; erlaubt sind nur Programme aus `allowedExecutables`. `${env:NAME}` in Argumenten wird aus der Umgebung gelesen. Es gibt keine automatischen Korrekturen, Installationen oder Deployments.

## Ausgangsstand je Ticket
`node harness/run.mjs --baseline AL-012` hält unmittelbar vor der Arbeit Prüfsummen aller Projektdateien in `harness/evidence/baseline-AL-012.json` fest; `--since-baseline AL-012` wertet nur neue, geänderte und gelöschte Dateien seit diesem Stand aus. Es wird nichts committet und nichts zurückgesetzt.

- Ein vorhandener Ausgangsstand bleibt erhalten, damit ein zweiter Aufruf während der Arbeit nichts verdeckt; neu nur mit `--fresh`. Stände, die älter als 14 Tage sind, und mehr als 20 werden entfernt.
- Fehlt der Stand, gilt jedes Gate.
- Die Zuordnung gilt je Datei: Was vorher schon geändert war und erneut geändert wird, steht unter `overlapping`. Änderungen anderer während der Arbeit zählen mit.
- Die Prüfungen beurteilen immer das ganze Projekt. `lastKnown` nennt ein früher nicht bestandenes Gate, das dieser Lauf nicht beurteilt hat.

## Anwendbarkeit (`--since-baseline <Ticket>`, `--since <Commit>`)
Gates mit `appliesTo` (Pfadmuster, optional Muster im AL-Inhalt, alte oder neue Fassung) sind `not_applicable`, wenn seit dem Commit keine passende Datei geändert wurde; uncommittete und neue Dateien zählen mit. Ohne `--since`, ohne Git, ohne Änderungen oder nach einer Änderung der Gate-Konfiguration gilt jedes Gate. `not_applicable` ist kein `pass`; `skipped` heißt weder bestanden noch nicht anwendbar. Um ein Gate immer zu verlangen, `appliesTo` entfernen.

## Was ein „pass“ belegt
| Art | Belegt | Belegt nicht |
|---|---|---|
| Textprüfung | Dateien, JSON, IDs, Namen, Verweise | dass AL kompiliert |
| Symbole | Pakete liegen in `.alpackages` | passende Version |
| Compiler | `alc` hat die App gebaut | Analyzer, Verhalten |
| Analyzer | Cops liefen; Zahl der Warnungen steht im Ergebnis | fachliche Richtigkeit |
| Tests | Lauf in der benannten Sandbox | Produktivverhalten |

`--static` läuft ohne AL-Werkzeuge, `--build` mit Compiler und Analyzern, jeweils ohne Sandbox-Tests.

## AL-Build
Compiler, Analyzer und .NET werden automatisch aus der installierten AL-Language-Erweiterung und den üblichen .NET-Orten ermittelt. Abweichende Orte: `AL_EXTENSION_PATH`, `ALC_DLL`, `DOTNET_PATH`. Symbole je App mit „AL: Download symbols“ laden. `node harness/run.mjs --doctor` zeigt, was gefunden wird. App wird vor der Test-App gebaut; Ausgabe nach `.output/`.

## Manuelle Nachweise (`harness/evidence/manual.json`)
Fingerprint aus der letzten Ausgabe bzw. `harness/evidence/latest.json` übernehmen (die Datei `manual.json` entsteht mit dem ersten Eintrag); nach Inhaltsänderungen wird der Nachweis ungültig.

```json
{ "ui-theme": { "status": "pass", "date": "2027-01-15", "note": "Light und Dark im BC-Client", "fingerprint": "<vollständiger Fingerprint>" } }
```
