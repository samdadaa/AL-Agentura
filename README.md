<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/Logo.png">
  <source media="(prefers-color-scheme: light)" srcset="assets/Logo.png">
  <img src="assets/Logo.png" alt="AL Agentura Logo" width="160">
</picture>

# AL Agentura

**AL-Projektstruktur und Agenten-Dokumentation für Microsoft Dynamics 365 Business Central – lokal, offline, ohne KI-Abhängigkeit.**

![Version](https://img.shields.io/badge/version-1.0.4-blue)
![VS Code](https://img.shields.io/badge/VS%20Code-%E2%89%A5%201.90-007ACC)
![Node](https://img.shields.io/badge/Node-%E2%89%A5%2022-339933)
![Lizenz](https://img.shields.io/badge/Lizenz-MIT-green)

</div>

## Nutzen

AL Agentura ergänzt neue **oder bestehende** AL-Projekte nach ausdrücklicher Auswahl um eine wartbare Ordnerstruktur, Markdown-Dokumentation und klare Regeln für Coding-Agenten. Danach schreiben Sie ein konkretes Ticket in `TODO.md` und starten Ihren vorhandenen Agenten.

Die Extension selbst enthält keine KI, benötigt keinen Account, sendet keine Projektdaten und funktioniert offline.

## Funktionen

- **Bestehendes AL-Projekt ergänzen** – fehlende Struktur und Dokumente mit Vorschau und Bestätigung anlegen.
- **Projekt analysieren** – Struktur und Metadaten ausschließlich lesen.
- **Eigenständiges Projektgerüst** – neues Projekt mit Dokumentation und `.code-workspace` (ohne kompilierbare AL-App, solange keine `app.json` bewusst erstellt oder übernommen wird).
- **Agenten-Dokumentation** – `AGENTS.md`, `TODO.md`, `GETTING_STARTED.md` sowie `docs/` (Architektur, Konventionen, Sicherheit, Tests, Projekt, Modulindex). Fachliche Inhalte bleiben **Zu prüfen**.
- **Strukturoptionen** – vorhandene Struktur bewahren, Standard-`src/<Objekttyp>`, fachliche Module oder nur Dokumentation.
- **Sicher und wiederholbar** – Konfliktprüfung, kein Überschreiben vorhandener Dateien, keine Duplikate bei erneutem Lauf.

Vorlagen folgen den Grundgedanken von [AL Guidelines](https://alguidelines.dev/); enthaltene Regeln sind anpassbare Empfehlungen.

## Screenshots

> Aufnahmen aus einem lokalen VSIX-Smoke-Test mit Demo-Dateien. Sie stammen aus früheren Entwicklungsständen und zeigen teils nicht mehr aktuelle Befehlsnamen und Versionsangaben (siehe Befehlstabelle unten).

![Befehle in der Command Palette](assets/screenshots/command-palette.png)

![Vorschau und Bestätigung fehlender Dateien](assets/screenshots/existing-project-preview.png)

![Installierte Erweiterung mit Logo](assets/screenshots/installed-extension.png)

## Ablauf

1. Projekt öffnen → Befehl wählen.
2. Struktur wird **nur gelesen** und ein Plan erstellt.
3. Vorschau mit neuen und vorhandenen Dateien sowie Konflikten.
4. Nach Zustimmung werden ausschließlich fehlende Dateien angelegt; Teilfehler werden gemeldet.

## Schnellstart

Voraussetzungen: VS Code Desktop ab **1.90** (Entwicklung: Node.js ab **22**). Microsoft AL Language ist keine Voraussetzung der Agentura-Funktionen; Kompilieren, Symbole und Debugging bleiben Aufgabe von AL Language.

Installation: Visual Studio Marketplace, **AL Agentura** (Publisher `SamerDadah`), oder lokal per *Extensions → … → Install from VSIX…*.

1. AL-Projekt in VS Code öffnen (z. B. Ordner mit `app.json`).
2. `Cmd/Ctrl + Shift + P` → **AL Agent: Setup Open AL Project**.
3. Modus wählen, optionale Module auswählen, Vorschau prüfen, **Fehlende Dateien anlegen** bestätigen.

| Befehl | Zweck |
| --- | --- |
| **AL Agent: Setup Open AL Project** | Fehlende Struktur und Dokumentation im geöffneten Projekt ergänzen |
| **AL Agent: Analyze Open AL Project** | Struktur und Metadaten nur lesen |
| **AL Agent: Open Project** | Projektordner öffnen |
| **AL Agent: Create Standalone Scaffold** | Neues Projektgerüst erstellen |

## Sicherheit und Grenzen

- Schreibvorgänge nur auf native lokale `file:`-Ziele; Pfade bleiben strikt im gewählten Ziel.
- Vorhandene `app.json`, `.al`-Dateien, Launch-Konfigurationen und Dokumente werden nicht überschrieben, verschoben oder umbenannt.
- Restricted Mode: Analyse und lokale Textvorlagen; keine Skripte, keine Templates als Code.
- Keine Telemetrie, keine Hintergrundaufträge, keine automatische Microsoft- oder Agenten-Integration.

## Dokumentation

| Thema | Datei |
| --- | --- |
| Konzept und Nicht-Ziele | [KONZEPT.md](KONZEPT.md) |
| Aufgaben und Status | [TODO.md](TODO.md) |
| Entwicklerhandbuch | [GETTING_STARTED.md](GETTING_STARTED.md) |
| Arbeitsvertrag für Coding-Agenten | [AGENTS.md](AGENTS.md) |
| Architektur und Entscheidungen | [docs/architecture/](docs/architecture/ARCHITECTURE.md) |
| Module | [docs/modules/INDEX.md](docs/modules/INDEX.md) |
| Konventionen | [docs/engineering/CONVENTIONS.md](docs/engineering/CONVENTIONS.md) |
| Sicherheit | [docs/security/SECURITY.md](docs/security/SECURITY.md) |
| Teststrategie | [docs/quality/TEST_STRATEGY.md](docs/quality/TEST_STRATEGY.md) |
| Lokale Entwicklung | [docs/operations/LOCAL_DEVELOPMENT.md](docs/operations/LOCAL_DEVELOPMENT.md) |
| Marketplace/Release | [docs/operations/MARKETPLACE.md](docs/operations/MARKETPLACE.md) |
| Änderungen | [CHANGELOG.md](CHANGELOG.md) |

## Entwicklung und Tests

```bash
npm ci
npm run compile
npm test            # Kompilieren + Node-Unit-Tests
npm run test:host   # echter VS-Code-Host (VS Code erforderlich)
npm run verify      # vollständiger Qualitätslauf inkl. Paketprüfung
npm run package     # VSIX erstellen
npm run clean:release  # generierte Artefakte und alte VSIX entfernen
```

Mit **F5** startet der Extension Development Host. Fehler und Vorschläge: [GitHub Issues](https://github.com/samdadaa/al-agentura/issues) – bitte keine Tokens, Secrets oder Kundendaten anhängen.

## Lizenz

[MIT](LICENSE) – Copyright © 2026 Samer Dadah.
