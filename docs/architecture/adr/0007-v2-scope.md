# ADR 0007 — V2: lokale Entwicklungsinfrastruktur, offline und anbieterneutral

Status: angenommen durch Nutzerauftrag TODO2.md (14.12.2026); Abnahme offen.

## Entscheidung
- Die Extension bleibt KI-frei, ohne Netzwerk, Konto, Telemetrie und ohne neue Runtime-Abhängigkeiten. Externe Agenten werden nur über Dateien und kopierbare Prompts bedient.
- V1-Schnellprofile (Standard/Modular) und ihr Ergebnis bleiben unverändert. _(Ersetzt durch [ADR 0008](0008-v2-remediation.md): eine Engine für alle Profile.)_ Freie Architekturen laufen über eine versionierte `ArchitectureSpec` (Schema 1).
- Beide Wege enden in denselben Planoperationen (`create`/`skip`/`conflict`) und denselben Writern. Es gibt keine zweite Schreibpipeline.
- Bestandsprojekte: weiterhin nur additiv; `.al`, `app.json`, `launch.json` werden dort nie erzeugt oder geändert.
- Quality Gates haben genau eine Implementierung: den mitgelieferten, abhängigkeitsfreien Runner `harness/run.mjs`. Extension, lokale Konsole und CI nutzen dieselbe Datei.
- Ein fehlendes Werkzeug ergibt `blocked`, nie `pass`.
- Prozessstart: V1 verbot jede Ausführung. V2 erlaubt sie ausschließlich in `src/commands/qualityGates.ts`: nur vertrauenswürdiger Workspace, modale Bestätigung mit allen Befehlen, ohne Shell, mit dem Runner aus der Extension (nicht dem aus dem Projekt). `tests/release.test.cjs` erzwingt diese Ausnahme.

## Folgen
Neue V2-Konfigurationen tragen `schemaVersion`; unbekannte neuere Versionen werden abgelehnt. V1-Manifeste bleiben gültig; keine Migration beim Aktivieren.
