<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://github.com/samdadaa/al-agentura/raw/HEAD/assets/Logo.png">
  <source media="(prefers-color-scheme: light)" srcset="https://github.com/samdadaa/al-agentura/raw/HEAD/assets/Logo.png">
  <img src="https://github.com/samdadaa/al-agentura/raw/HEAD/assets/Logo.png" alt="AL Agentura Logo" width="160">
</picture>

# AL Agentura

**AL-Projektstruktur und Agenten-Dokumentation für Microsoft Dynamics 365 Business Central – lokal, offline, ohne KI-Abhängigkeit.**

![Version](https://img.shields.io/badge/version-2.0.0-blue)
![VS Code](https://img.shields.io/badge/VS%20Code-%E2%89%A5%201.90-007ACC)
![Node](https://img.shields.io/badge/Node-%E2%89%A5%2022-339933)
![Lizenz](https://img.shields.io/badge/Lizenz-MIT-green)

</div>

## Nutzen

AL Agentura bereitet neue oder bestehende AL-Projekte so vor, dass ein externer Coding-Agent direkt arbeiten kann: passende Ordnerstruktur, knappe Regeln, ticketbezogener Kontext, reproduzierbare Prüfungen.

Die Extension enthält keine KI, braucht keinen Account, sendet keine Daten und funktioniert offline.

## Funktionen

- **Complete AL Project** (empfohlen) – das AL-Projekt selbst anlegen (z. B. mit Microsoft **AL: Go!**), dann Struktur, Regeln und Prüfungen ergänzen. `app.json` und `launch.json` bleiben unverändert.
- **Create Standalone Scaffold** – ohne AL Language; Ergebnis ist noch nicht entwicklungsbereit.
- **Profile** – *Standard*, *Modular*, **angepasste Architektur** (Module mit eigenem Layout, Fähigkeiten, freie Ordner, Multi-App) oder eine importierte Spezifikation (`al-agentura.json`).
- **AL-Entwicklungsregeln** – versionierte, offline nutzbare Regelbibliothek mit Quellen in jedem Projekt.
- **Readiness** – zeigt, was bis zum ersten Build fehlt, und bietet den nächsten Schritt an.
- **Dateifreie Vorschau** – Baumansicht des echten Plans; es entsteht weder ein ungespeichertes Dokument noch eine Datei.
- **ControlAddIn-Standard** – bei JS-Arbeitsbereichen Regelprofil, Bridge-Vertrag, Starter und passende Prüfungen.
- **Kontextpakete** – pro Ticket nur Pflichtregeln, betroffene Module und gezielte Quellpfade; Budget und Auslassungen sichtbar.
- **Harness und Quality Gates** – abhängigkeitsfreier Runner; ein fehlendes Werkzeug ist `blocked`, nie `pass`.
- **Bestandsprojekte** – analysieren, einrichten und gezielt nachrüsten, ohne etwas zu verschieben oder zu überschreiben.
- **FinOps** – selbst importierte Nutzungs- und Preisdaten lokal auswerten.

## Screenshots

> Aufnahmen aus einem lokalen VSIX-Smoke-Test mit Demo-Dateien. Sie stammen aus früheren Entwicklungsständen und zeigen teils nicht mehr aktuelle Befehlsnamen und Versionsangaben (siehe Befehlstabelle unten).

![Befehle in der Command Palette](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/command-palette.png)

![Vorschau und Bestätigung fehlender Dateien](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/existing-project-preview.png)

![Installierte Erweiterung mit Logo](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/installed-extension.png)

## Schnellstart

Voraussetzungen: VS Code Desktop ab **1.90**. Zum Kompilieren die Erweiterung *AL Language*; für den Harness in der Konsole Node.js ab **20**.

1. AL-Projekt anlegen, z. B. `Cmd/Ctrl + Shift + P` → **AL: Go!**, und warten, bis es geöffnet ist. Soll eine Test-App dazu, als Pfad `<Projekt>/<Projekt>` wählen.
2. **AL Agent: Complete AL Project** → Profil wählen.
3. Vorschau prüfen und bestätigen.
4. **AL: Download symbols** → **AL Agent: Check Readiness** → **AL Agent: Run Quality Gates**.
5. Ticket in `TODO.md` schreiben → **AL Agent: Create Context Package** → an den Agenten übergeben.

| Befehl | Zweck |
| --- | --- |
| **AL Agent: Start** | Zentraler Einstieg |
| **AL Agent: Complete AL Project** | Vorhandenes AL-Projekt um Struktur, Regeln und Prüfungen ergänzen |
| **AL Agent: Create Standalone Scaffold** | Gerüst ohne AL Language |
| **AL Agent: Check Readiness** | Was fehlt bis zur Entwicklung? |
| **AL Agent: Setup Open AL Project** | Basisdokumentation in Bestandsprojekten ergänzen |
| **AL Agent: Improve Project** | Fähigkeiten, Module oder Agent-Adapter nachrüsten |
| **AL Agent: Analyze Open AL Project** | Nur lesen |
| **AL Agent: Preview Architecture** | Spezifikation als Baum ansehen |
| **AL Agent: Create Context Package** | Kontext für genau ein Ticket |
| **AL Agent: Check Context Drift** | Veraltete Dokumentation erkennen und nach Bestätigung aktualisieren |
| **AL Agent: Run Quality Gates** | Prüfungen ausführen (nur vertrauenswürdige Ordner) |
| **AL Agent: FinOps** | Nutzung und rechnerische Kosten |
| **AL Agent: Open Project** | Projektordner öffnen |

## Komplexes Beispiel

Abrechnung mit unterschiedlich aufgebauten Modulen: **Angepasste Architektur** wählen oder diese Datei importieren.

```json
{
  "schemaVersion": 1,
  "name": "Billing Suite",
  "layout": "modular",
  "features": ["harness"],
  "modules": [
    { "name": "Billing", "layout": "by-object-type", "objectTypes": ["Tables", "Codeunits"], "dependsOn": ["shared"] },
    { "name": "Metering", "layout": "custom", "folders": ["Import", "Validation"] },
    { "name": "Shared" }
  ]
}
```

Module ohne Angaben bleiben flach. `app.json` entsteht nur, wenn Publisher, Version, Runtime und ID-Bereich angegeben werden.

## Bestandsprojekt nachrüsten

**AL Agent: Improve Project** → Befunde mit Begründung lesen → Fähigkeiten wählen → Vorschau → **Fehlende Dateien anlegen**. Vorhandene Dateien bleiben byteidentisch; `al-agentura.json` und unveränderte erzeugte Dokumente werden nur nach eigener Bestätigung aktualisiert. `.al`-Starter werden als `.al.template` abgelegt, `app.json` wird in Bestandsprojekten nie erzeugt oder geändert.

## Quality Gates

`node harness/run.mjs --evidence` oder der Befehl in VS Code. Compiler und Analyzer der AL Language sowie die passende .NET-Laufzeit werden automatisch gefunden; nötig sind Symbole in `.alpackages`. AppSource-Projekte melden so lange Analyzer-Fehler, bis die Publisher-Angaben in `app.json` stehen. Manuelle Gates werden mit Fingerprint nachgewiesen; siehe `harness/README.md` im Zielprojekt.

## Sicherheit und Grenzen

- Schreibvorgänge nur auf lokale `file:`-Ziele, nach Vorschau und Zustimmung. Überschrieben werden nur unveränderte, von AL Agentura erzeugte Dokumente, nach Auswahl und Bestätigung.
- Die Extension startet kein `AL: Go!` und wartet nicht darauf.
- Nicht automatisiert geprüft: BC-Client, AL-Tests in einer Sandbox, Windows und Linux.
- Restricted Mode: Lesen und Textvorlagen; **keine** Programmausführung.
- Quality Gates führen Befehle aus der Projektkonfiguration erst nach Bestätigung aller Befehle aus, ohne Shell. Nur für vertraute Projekte bestätigen.
- Keine Telemetrie, keine eigenen Netzwerkzugriffe, keine Agent-Steuerung. Installation von AL Language und Symboldownload erfolgen nur auf Klick über VS Code bzw. Microsoft.
- AL-Parser, Secret- und Bridge-Prüfung sind Textprüfungen ohne Garantie. Ein Browser-Mock belegt keine BC-Kompatibilität.
- Tokenzahlen sind eine gekennzeichnete Schätzung (Zeichen/4).

## Fehlerbehebung

| Meldung | Ursache und Schritt |
| --- | --- |
| Gate `blocked`: Compiler oder Analyzer fehlt | AL Language installieren; abweichende Orte über `ALC_DLL`, `AL_EXTENSION_PATH`, `DOTNET_PATH` |
| Gate `blocked`: Symbole fehlen | „AL: Download symbols“ je App |
| `alc` startet nicht | Benötigte .NET-Laufzeit installieren |
| Vorschau: „Konflikte im Plan“ | Datei/Ordner mit abweichender Art oder Schreibweise zuerst klären |
| „Ein Setup ist bereits geöffnet“ | Offenen Wizard oder Vorschau schließen |
| Spezifikation abgelehnt | Meldung nennt das Feld; nur `schemaVersion` 1 |

## Dokumentation

| Thema | Datei |
| --- | --- |
| Konzept und Nicht-Ziele | [KONZEPT.md](https://github.com/samdadaa/al-agentura/blob/HEAD/KONZEPT.md) |
| Aufgaben und Status (V2) | [TODO2.md](https://github.com/samdadaa/al-agentura/blob/HEAD/TODO2.md), [Nachbesserung](https://github.com/samdadaa/al-agentura/blob/HEAD/TODO2_FIX.md) |
| V1-Historie | [TODO.md](https://github.com/samdadaa/al-agentura/blob/HEAD/TODO.md) |
| Entwicklerhandbuch | [GETTING_STARTED.md](https://github.com/samdadaa/al-agentura/blob/HEAD/GETTING_STARTED.md) |
| Arbeitsvertrag für Coding-Agenten | [AGENTS.md](https://github.com/samdadaa/al-agentura/blob/HEAD/AGENTS.md) |
| Architektur und Entscheidungen | [docs/architecture/](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/architecture/ARCHITECTURE.md) |
| Module | [docs/modules/INDEX.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/modules/INDEX.md) |
| Konventionen | [docs/engineering/CONVENTIONS.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/engineering/CONVENTIONS.md) |
| Sicherheit | [docs/security/SECURITY.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/security/SECURITY.md) |
| Teststrategie | [docs/quality/TEST_STRATEGY.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/quality/TEST_STRATEGY.md) |
| Lokale Entwicklung | [docs/operations/LOCAL_DEVELOPMENT.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/operations/LOCAL_DEVELOPMENT.md) |
| Marketplace/Release | [docs/operations/MARKETPLACE.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/operations/MARKETPLACE.md) |
| Änderungen | [CHANGELOG.md](https://github.com/samdadaa/al-agentura/blob/HEAD/CHANGELOG.md) |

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

[MIT](https://github.com/samdadaa/al-agentura/blob/HEAD/LICENSE) – Copyright © 2026 Samer Dadah.
