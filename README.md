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

- **Eigene Seitenleiste** – das Symbol „AL Agentura“ in der Activity Bar zeigt Status, nächsten Schritt und eine Karte je Aufgabe. Abläufe öffnen in einem Arbeitsbereichs-Panel (Stepper, Baumvorschau, Ergebnisse) statt in Dialogketten; geschrieben wird erst im letzten Schritt.
- **Complete AL Project** – ergänzt ein AL-Projekt, das Sie selbst angelegt haben (z. B. mit Microsoft **AL: Go!**), um Ordnerstruktur, Regeln, Agenten-Kontext und Prüfungen. `app.json` und `launch.json` der App bleiben unverändert.
- **Architektur-Profile** – *Standard*, *Modular* oder **angepasste Architektur** (Module mit eigenem Layout, Fähigkeiten, freie Ordner, optional Test-App und ControlAddIn-Starter).
- **AL-Entwicklungsregeln** – versionierte, offline nutzbare Regelbibliothek mit Quellen in jedem Projekt; die Ebene jeder Regel ist gekennzeichnet (Plattform, Empfehlung, Konvention).
- **Readiness** – zeigt, was bis zum ersten Build fehlt, und bietet den nächsten Schritt an.
- **Dateifreie Vorschau** – Baumansicht des echten Plans; es entsteht weder ein ungespeichertes Dokument noch eine Datei.
- **Kontextpakete** – für ein oder mehrere gewählte Tickets (auch alle auf einmal) nur Pflichtregeln, betroffene Module und gezielte Quellpfade; Budget und Auslassungen sichtbar.
- **Harness und Quality Gates** – abhängigkeitsfreier Runner; ein fehlendes Werkzeug ist `blocked`, nie `pass`; nicht ausgeführte Pflichtprüfungen werden als solche genannt.
- **Improve Project** – prüft ein Projekt gegen die gewünschte Architektur und rüstet fehlende Fähigkeiten nach, ohne etwas zu verschieben oder zu überschreiben.
- **Context Drift** – erkennt veraltete erzeugte Dokumentation und aktualisiert sie nach Bestätigung.

## Screenshots

Aufnahmen aus dem Extension Development Host mit einem frisch angelegten Projekt.

**Befehle in der Command Palette**

![Befehle in der Command Palette](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/command-palette.png)

**Start-Menü** (zentraler Einstieg)

![Start-Menü](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/start-menu.png)

**Complete AL Project: Übersicht der Architektur** und **Fähigkeiten** (optional)

![Architektur-Übersicht](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/architecture-overview.png)

![Fähigkeiten wählen](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/architecture-capabilities.png)

**Objekttyp-Ordner je Modul**

![Objekttypen wählen](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/object-types.png)

**Ergebnis im Arbeitsbereich:** App, Test-App und Projektdateien nebeneinander

![Arbeitsbereich mit App, Test-App und Projektdateien](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/workspace-structure.png)

## Anleitung: vom leeren Ordner zum arbeitsfähigen Projekt

Voraussetzungen: VS Code Desktop ab **1.90**, die Erweiterung *AL Language* von Microsoft, für den Harness in der Konsole Node.js ab **20**.

### 1. AL-Projekt selbst anlegen
`Cmd/Ctrl + Shift + P` → **AL: Go!**, Plattform und Name wählen, warten, bis das Projekt geöffnet ist.

- **Mit Test-App:** Als Pfad `<Projektname>/App` angeben (z. B. `Agentura2/App`). Die Test-App legt AL Agentura im nächsten Schritt **neben** der App an. Sie darf nie in den App-Ordner gelegt werden, sonst kompiliert der Compiler sie in die App hinein (das Gate *Keine verschachtelten Apps* meldet das).
- **Ohne Test-App:** ein normaler Pfad genügt.

### 2. Projekt ergänzen
Im geöffneten App-Ordner in der Seitenleiste **AL Agentura** die Karte **AL-Projekt ergänzen** wählen (oder **AL Agent: Complete AL Project** ausführen). Das Panel führt Schritt für Schritt; die Leiste oben zeigt Fortschritt und Gewähltes, „Zurück“ ist jederzeit möglich.

1. **Projektart wählen:** *Standard* (Ordner Tables, Pages, Codeunits, PermissionSets), *Modular* (fachliche Module) oder *Angepasste Architektur* (Module, Fähigkeiten, Projektaufnahme, Ordner). Die Projektaufnahme ist optional; leere Punkte erscheinen als „offen“ in der Dokumentation.
2. **Test-App (nur wenn gewählt):** Publisher bestätigen oder ändern und den vorgeschlagenen Objekt-ID-Bereich prüfen. Der Bereich beginnt hinter dem der App und ist anpassbar; Werte aus der `app.json` der App werden nie überschrieben.
3. **Vorschau prüfen** und **Fehlende Dateien anlegen** bestätigen. Vorhandene Dateien bleiben unberührt; was Microsoft während der Vorschau anlegt (Symbole, Snapshots), stört nicht.
4. **Arbeitsbereich öffnen:** Liegt die Struktur über dem geöffneten Ordner (Test-App, `docs`, `harness`, `AGENTS.md`), zeigt die Meldung die Schaltfläche **Arbeitsbereich öffnen**. Ab jetzt im Arbeitsbereich arbeiten: App, Test-App und Projektdateien sind dort gemeinsam sichtbar.

### 3. Entwicklungsumgebung herstellen
**AL: Download symbols** (je App), dann **AL Agent: Check Readiness** und **AL Agent: Run Quality Gates**. Compiler, Analyzer und .NET-Laufzeit werden automatisch aus *AL Language* gefunden.

### 4. Mit einem Coding-Agenten arbeiten
1. Ticket in `TODO.md` schreiben.
2. **AL Agent: Create Context Package**: ein oder mehrere Tickets wählen (Kontrollkästchen oben links wählt alle). Das Paket wird angezeigt und nicht gespeichert; es lässt sich kopieren oder durch einen **Kurz-Prompt** ersetzen. Der Agent liest `AGENTS.md`, `TODO.md` und die verlinkten Dokumente ohnehin selbst im Projekt, der Kurz-Prompt genügt also für spätere Aufträge.
3. Paket oder Kurz-Prompt (alternativ den Startprompt aus `GETTING_STARTED.md`) an den Agenten übergeben. Ein beauftragtes Ticket umfasst Umsetzung, Tests, Fehlerkorrekturen und Dokumentation.
4. Nach Änderungen: **Run Quality Gates** und **Check Context Drift**.

### Befehle

| Befehl | Zweck |
| --- | --- |
| **AL Agent: Start** | Öffnet die Seitenleiste „AL Agentura“ mit allen Aufgaben |
| **AL Agent: Complete AL Project** | Angelegtes AL-Projekt um Struktur, Regeln und Prüfungen ergänzen |
| **AL Agent: Check Readiness** | Was fehlt bis zur Entwicklung? |
| **AL Agent: Improve Project** | Fähigkeiten, Module oder Agent-Adapter nachrüsten |
| **AL Agent: Create Context Package** | Kontext oder Kurz-Prompt für ein oder mehrere Tickets |
| **AL Agent: Check Context Drift** | Veraltete Dokumentation erkennen und nach Bestätigung aktualisieren |
| **AL Agent: Run Quality Gates** | Prüfungen ausführen (nur vertrauenswürdige Ordner) |

## Komplexes Beispiel

Abrechnung mit unterschiedlich aufgebauten Modulen: **Angepasste Architektur** wählen. Die Spezifikation liegt danach als `al-agentura.json` im Projekt und lässt sich von Hand erweitern; **Improve Project** gleicht sie mit dem Projekt ab.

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

Module ohne Angaben bleiben flach. Technische Werte (Publisher, Version, Runtime, ID-Bereich) kommen aus der `app.json` der App, nichts wird erfunden.

## Bestehendes Projekt nachrüsten

**AL Agent: Improve Project** → Befunde mit Begründung lesen → Fähigkeiten wählen → Vorschau → **Fehlende Dateien anlegen**. Vorhandene Dateien bleiben byteidentisch; `al-agentura.json` und unveränderte erzeugte Dokumente werden nur nach eigener Bestätigung aktualisiert. Enthält ein Projekt eigenen AL-Code, liegen `.al`-Starter als `.al.template` bei; `app.json` wird nie geändert.

## Quality Gates

`node harness/run.mjs --evidence` oder der Befehl in VS Code. Compiler und Analyzer der AL Language sowie die passende .NET-Laufzeit werden automatisch gefunden; nötig sind Symbole in `.alpackages`. AppSource-Projekte melden so lange Analyzer-Fehler, bis die Publisher-Angaben in `app.json` stehen. Manuelle Gates werden mit Fingerprint nachgewiesen; siehe `harness/README.md` im Zielprojekt.

## Sicherheit und Grenzen

- Schreibvorgänge nur auf lokale `file:`-Ziele, nach Vorschau und Zustimmung; die Test-App entsteht neben der App im Elternordner des geöffneten Projekts. Überschrieben werden nur unveränderte, von AL Agentura erzeugte Dokumente, nach Auswahl und Bestätigung.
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
