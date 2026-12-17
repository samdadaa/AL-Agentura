<div align="center">

[English](https://github.com/samdadaa/al-agentura/blob/HEAD/README.md) · **Deutsch**

<img src="https://github.com/samdadaa/al-agentura/raw/HEAD/assets/Logo.png" alt="AL Agentura Logo" width="160">

# AL Agentura

![Version](https://img.shields.io/badge/version-2.2.0-0A9E91?style=flat-square)
![VS Code](https://img.shields.io/badge/VS%20Code-%E2%89%A5%201.90-007ACC?style=flat-square)
![Business Central](https://img.shields.io/badge/Dynamics%20365-Business%20Central-1D2470?style=flat-square)
![Offline](https://img.shields.io/badge/Betrieb-lokal%20%C2%B7%20offline-4B46F5?style=flat-square)
![Ohne KI](https://img.shields.io/badge/Extension-ohne%20KI%20%C2%B7%20keine%20Telemetrie-0B6E8A?style=flat-square)
![Lizenz](https://img.shields.io/badge/Lizenz-MIT-2EA043?style=flat-square)

**Ein AL-Projekt so vorbereiten, dass Sie und Ihr Coding-Agent sofort arbeiten können: Struktur, Regeln, ticketbezogener Kontext und reproduzierbare Prüfungen, für Microsoft Dynamics 365 Business Central**

**Version 2.2.0** · Deutsch und Englisch (folgt der VS-Code-Sprache) · VS Code ab 1.90 · Windows, macOS, Linux

</div>

## Inhalt

1. [Produktübersicht](#1-produktübersicht)
2. [Warum AL Agentura?](#2-warum-al-agentura)
3. [So sieht die Bedienung aus](#3-so-sieht-die-bedienung-aus)
4. [Schnellstart](#4-schnellstart)
5. [Funktionsumfang](#5-funktionsumfang)
6. [Was im Projekt entsteht](#6-was-im-projekt-entsteht)
7. [Mit einem Coding-Agenten arbeiten](#7-mit-einem-coding-agenten-arbeiten)
8. [Beispiele und Einstellungen](#8-beispiele-und-einstellungen)
9. [Quality Gates](#9-quality-gates)
10. [Sicherheit und Grenzen](#10-sicherheit-und-grenzen)
11. [Fehlerbehebung](#11-fehlerbehebung)
12. [Dokumentation](#12-dokumentation)
13. [Entwicklung und Tests](#13-entwicklung-und-tests)

---

## 1. Produktübersicht

Ein Coding-Agent arbeitet nur so gut, wie sein Projekt vorbereitet ist: Er braucht klare Ordner, knappe verbindliche Regeln, den passenden Ausschnitt des Projekts und eine Prüfung, die sagt, ob seine Arbeit stimmt. Das von Hand aufzubauen kostet bei jedem AL-Projekt Zeit.

**AL Agentura ergänzt ein AL-Projekt, das Sie selbst angelegt haben (zum Beispiel mit Microsoft *AL: Go!*), um genau diese Grundlagen.** Sie klicken sich in einer eigenen Seitenleiste durch wenige Schritte, sehen vorher als Baum, was entstehen würde, und bestätigen erst am Ende. Vorhandene Dateien bleiben unverändert. Danach schreiben Sie ein Ticket in `TODO.md` und übergeben es Ihrem Agenten.

```
AL-Projekt anlegen → Projekt ergänzen → Bereitschaft prüfen → Ticket schreiben → Kontextpaket an den Agenten → Quality Gates
```

Die Extension enthält **keine KI**, braucht **keinen Account**, sendet **selbst keine Daten** (nur „Send to Agent“ gibt auf Ihren Klick Tickettext an Ihren Agenten) und funktioniert **offline**. Sie ist kein AL-Compiler und kein Agenten-Orchestrator; Ihren Agenten (Claude Code, Copilot, Codex und andere) behalten Sie.

---

## 2. Warum AL Agentura?

- **Ein Einstieg, klare Schritte.** Seitenleiste mit Status und nächstem Schritt statt Befehlsliste und Dialogketten.
- **Erst sehen, dann schreiben.** Die Vorschau zeigt den echten Plan als Baum. Geschrieben wird nur nach Ihrer Bestätigung, und nur, was fehlt.
- **Nichts wird überschrieben.** Vorhandene Dateien bleiben byteidentisch; Abweichendes können Sie vergleichen.
- **Passende Architektur.** *Standard*, *Modular* oder eine **angepasste Architektur** mit eigenen Modulen, Ordnern und Fähigkeiten.
- **Weniger Kontext, bessere Ergebnisse.** Kontextpakete enthalten nur Pflichtregeln, betroffene Module und gezielte Quellpfade für die gewählten Tickets.
- **Ehrliche Prüfungen.** Ein fehlendes Werkzeug ist `blocked`, nie `pass`; nicht ausgeführte Pflichtprüfungen werden als solche genannt.
- **Ruhig im Betrieb.** Keine Telemetrie, keine Netzwerkzugriffe, keine Laufzeit-Abhängigkeiten.

---

## 3. So sieht die Bedienung aus

Aufnahmen aus dem Extension Development Host: Seitenleiste „AL Agentura“, Projekt ergänzen Schritt für Schritt, Vorschau, Ergebnis, Bereitschaft und Kontextpaket. Die Bilder wechseln automatisch.

![Bedienung von AL Agentura in VS Code: Seitenleiste, Schritte, Vorschau, Ergebnis, Kontextpaket](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/anleitung.png)

### Ticketverwaltung

Ein Ticket anlegen, die Details ansehen, die erzeugte `TODO.md` öffnen und die Liste nach Status und Priorität filtern. Auch diese Bilder wechseln automatisch.

![Ticketverwaltung: neues Ticket, Detailansicht, TODO.md, Ticketliste mit Filtern](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/anleitung-tickets.png)

---

## 4. Schnellstart

| | |
|---|---|
| Voraussetzungen | VS Code ab **1.90**, die Erweiterung **AL Language** (Microsoft); für den Harness in der Konsole **Node.js ab 20** |
| Offen | Ihr AL-Projekt als Ordner in VS Code |
| Zeitbedarf | wenige Minuten bis zum ersten Ticket |

### Schritt 1: AL-Projekt selbst anlegen

`Cmd/Ctrl + Shift + P` → **AL: Go!**, Plattform und Name wählen, warten, bis das Projekt geöffnet ist.

- **Mit Test-App:** Als Pfad `<Projektname>/App` angeben (z. B. `Demo/App`). AL Agentura legt die Test-App im nächsten Schritt **neben** der App an. Sie darf nie in den App-Ordner, sonst kompiliert der Compiler sie in die App hinein (das Gate *Keine verschachtelten Apps* meldet das).
- **Ohne Test-App:** ein normaler Pfad genügt.

Die Extension startet *AL: Go!* nicht selbst.

### Schritt 2: Projekt ergänzen

Klicken Sie in der Activity Bar auf das **AL-Symbol** (oder in der Titelleiste des Editors), dann auf die Karte **Projekt ergänzen**. Das Panel führt durch die Schritte; links sehen Sie Fortschritt und Gewähltes, **Zurück** ist jederzeit möglich.

1. **Projektart:** *Standard* (Ordner Tables, Pages, Codeunits, PermissionSets), *Modular* (fachliche Module) oder *Angepasst* (Module, Objekttypen, Fähigkeiten, Projektaufnahme).
2. **Test-App** (nur wenn gewählt): Publisher bestätigen und den vorgeschlagenen Objekt-ID-Bereich prüfen. Der Bereich beginnt hinter dem der App und ist anpassbar; Werte aus Ihrer `app.json` werden nie überschrieben.
3. **Vorschau:** Der Baum zeigt, was neu entsteht, was schon da ist und was übersprungen wird. Noch wurde nichts geschrieben.
4. **Ausführen:** **Fehlende Dateien anlegen** bestätigen. Was Microsoft während der Vorschau anlegt (Symbole, Snapshots), stört nicht.
5. **Arbeitsbereich öffnen:** Liegt die Struktur über dem geöffneten Ordner (Test-App, `docs`, `harness`, `AGENTS.md`), bietet das Ergebnis **Arbeitsbereich öffnen** an. Ab jetzt dort arbeiten: App, Test-App und Projektdateien sind gemeinsam sichtbar.

### Schritt 3: Entwicklungsumgebung herstellen

**AL: Download symbols** (je App), dann in der Seitenleiste **Bereitschaft prüfen** und **Quality Gates**. Compiler, Analyzer und .NET-Laufzeit werden automatisch aus *AL Language* gefunden.

### Schritt 4: Ticket schreiben und Agent starten

Seitenleiste → **New Ticket**: Titel und Anforderungen eingeben → **Create Ticket**. Danach **Kontextpaket** erzeugen und dem Agenten übergeben. Details in [Abschnitt 7](#7-mit-einem-coding-agenten-arbeiten).

#### Ticketverwaltung

**Felder.** Pflicht sind Titel und mindestens eine Anforderung. Optional: Ausgangssituation, Akzeptanzkriterien, Abhängigkeiten. Priorität (Vorgabe Normal) ist wählbar.

**Automatisch erzeugt:** Ticketnummer, Status *Open*, Erstellungs- und Änderungsdatum, Testcheckliste (angepasst an AL-Projekt, Test-App, ControlAddIn, Harness) und Abnahmecheckliste. Jede nicht leere Zeile wird eine offene Checkbox; eingefügte Aufzählungszeichen und Checkboxen werden entfernt. Leere Abschnitte entfallen. Nichts wird fachlich ergänzt, keine KI, kein Netzwerk.

**Nummerierungsmodi** (im Formular wählbar, je Projekt gemerkt):

| Modus | Verhalten |
| --- | --- |
| *Local / Automatic* | Höchste Nummer des Präfixes in der Ticketdatei + 1; führende Nullen wie vorhanden, Lücken bleiben |
| *External / Manual* | Nummer aus Azure DevOps o. ä.: `4821` → `AL-4821`; eine vollständige Nummer bleibt unverändert |

Präfix: Einstellung `alAgentura.tickets.prefix`, sonst `affix` aus `al-agentura.json`, sonst das Präfix vorhandener Tickets, sonst `AL`.

**Datei.** AL Agentura findet alle `TODO*.md` im geöffneten Ordner und seinen Unterordnern (Monorepo mit einer Liste je Projekt); Abhängigkeiten, Ausgabe- und versteckte Ordner sowie Verknüpfungen werden übergangen. Unter *Ordner* und *Ticketdatei* wählen Sie die Liste; ein Projekt mit `app.json` ohne Liste wird mit angeboten. Vorgabe ist die `TODO.md` im geöffneten Ordner, sonst die erste gefundene; `alAgentura.tickets.file` legt eine andere fest. Neue Tickets werden angehängt, Vorhandenes bleibt Byte für Byte erhalten. Status-, Prioritäts- und Datumsschreibweise richten sich nach der Datei (z. B. *Offen*, *P1*).

**Übersicht.** Suche, Filter nach Status und Priorität, Fortschritt (nur Checkboxen unter *Anforderungen*). Vollständig abgehakt heißt nicht *Done*.

**Liste.** Spalten Status, Priorität, Fortschritt, *Erstellt am*, *Bearbeitet am*. Gefiltert wird nach Text, Status, Priorität und Datumsbereich (Kalender). Tickets ohne Datum erscheinen bei aktivem Datumsfilter nicht; die Anzahl wird genannt.

**Format für Agenten.** Erkannt wird nur `## Präfix-Nummer — Titel` (zwei Rauten); Abschnitte beginnen mit `###`. Neue Ticketdateien erklären das oben in einem Kommentar, erzeugte `AGENTS.md` enthalten den Abschnitt, und *Ticketformat für Agenten* hängt ihn nach Vorschau an eine vorhandene `AGENTS.md` an. Ältere Einträge in anderer Form bleiben unverändert.

**Status und Löschen.** Der Status wird direkt in seiner Spalte der Liste geändert und sofort gespeichert. Ein oder mehrere Tickets ankreuzen und *Löschen* wählen: Nach einer Rückfrage, die sie nennt, wird ihr gesamter Inhalt aus der Datei entfernt. Ein inzwischen geändertes Ticket wird nicht gelöscht.

**Details.** Ein Klick auf ein Ticket zeigt alle Abschnitte. Status und Priorität (feste Auswahlfelder) und jede Checkbox werden beim Anklicken sofort gespeichert. Von dort: *Bearbeiten* oder *In Datei öffnen*.

**Synchronisierung.** Die Datei ist die einzige Datenquelle. Änderungen von Agenten, Git oder dem Editor erscheinen ohne Zutun in Liste, Details und offenem Formular. Im Formular bleiben Ihre Eingaben erhalten; unberührte Felder und abgehakte Punkte werden übernommen. Haben beide dasselbe Feld geändert, zeigt AL Agentura den Stand der Datei und überschreibt ihn nur auf *Meine Angaben speichern*. Nicht gespeicherte Eingaben bleiben beim Wechsel der Ansicht erhalten, aber nicht über das Schließen von VS Code hinaus.

**Grenzen.** Bei ungespeicherten Änderungen im Editor wird nicht geschrieben. Abschnitte, die das Formular nicht verlustfrei darstellen kann (z. B. verschachtelte Checklisten), bearbeiten Sie direkt in der Datei. Lokale Nummern sind nur innerhalb einer Datei eindeutig: Bei paralleler Arbeit auf mehreren Branches die externe Nummer verwenden; Doppelte nach einem Merge werden gemeldet, nie umnummeriert.

### Befehle

Alle Aufgaben stehen als Karten in der Seitenleiste. Über die Befehlspalette (`Cmd/Ctrl + Shift + P`):

| Befehl | Zweck |
| --- | --- |
| **AL Agent: Start** | Öffnet die Seitenleiste „AL Agentura“ mit allen Aufgaben |
| **AL Agent: Complete AL Project** | Angelegtes AL-Projekt um Struktur, Regeln und Prüfungen ergänzen |
| **AL Agent: Check Readiness** | Was fehlt bis zur Entwicklung? |
| **AL Agent: Improve Project** | Fähigkeiten, Module oder Agent-Adapter nachrüsten |
| **AL Agent: Create Context Package** | Kontext oder Kurz-Prompt für ein oder mehrere Tickets |
| **AL Agent: New Ticket** | Neues Ticket in einem Formular anlegen |
| **AL Agent: Ticket Management** | Tickets suchen, bearbeiten, Fortschritt sehen |
| **AL Agent: Check Context Drift** | Veraltete Dokumentation erkennen und nach Bestätigung aktualisieren |
| **AL Agent: Run Quality Gates** | Prüfungen ausführen (nur vertrauenswürdige Ordner) |

---

## 5. Funktionsumfang

<details open>
<summary><b>Projekt ergänzen</b></summary>

- Stepper in einem Panel: Projektart, Module, Objekttypen, Fähigkeiten, Projektaufnahme, Test-App, Vorschau, Ausführen, Ergebnis.
- *Standard*, *Modular* oder *Angepasst*; die Architektur-Engine legt nur die Ordner an, die das Projekt braucht.
- Optionale Fähigkeiten: ControlAddIn mit Starter, API, Reports, Übersetzungen, Hintergrundprozesse, separate Test-App, UI-Tests, Harness und Quality Gates, Testdatenstrategie, CI-Beispiel.
- Unvollständige Eingaben bleiben als Entwurf erhalten und lassen sich verwerfen.
- `app.json` und `launch.json` Ihrer App bleiben unverändert.
</details>

<details>
<summary><b>Bereitschaft</b></summary>

- Zeigt Stufe für Stufe, was bis zum ersten Build fehlt: AL-Projekt, AL Language, AL-Konfiguration, Verbindung (`launch.json`), Symbole, Compiler und .NET; dann „bereit zum Kompilieren“, „Build bestätigt“, „Sandbox bereit“.
- Bietet den nächsten Schritt als Knopf an (zum Beispiel Symbole laden).
</details>

<details>
<summary><b>Projekt verbessern</b></summary>

- Befund mit Begründung, dann Auswahl von Fähigkeiten, Agent-Adaptern (Claude, Copilot) und neuen Modulen.
- Vorschau, bestätigtes Anlegen nur fehlender Dateien, danach Vergleich abweichender Dateien.
- `al-agentura.json` und unveränderte erzeugte Dokumente werden nur nach eigener Bestätigung aktualisiert.
</details>

<details>
<summary><b>Kontextpakete</b></summary>

- Für ein oder mehrere Tickets (auch alle auf einmal): Pflichtregeln, betroffene Module, gezielte Quellpfade.
- Budget und Auslassungen sind sichtbar; die Größe wird als gekennzeichnete Schätzung (Zeichen/4) angegeben.
- Das Paket wird angezeigt, nicht gespeichert; kopierbar als Vollpaket oder als Kurz-Prompt.
</details>

<details>
<summary><b>Kontextstand (Drift)</b></summary>

- Erkennt veraltete erzeugte Dokumentation und veraltete Kontextpakete.
- Aktualisiert nur unveränderte erzeugte Dateien, nach Auswahl und Bestätigung, mit Vergleich und Protokoll. Von Hand bearbeitete Dateien werden nie überschrieben.
</details>

<details>
<summary><b>Harness und Quality Gates</b></summary>

- Abhängigkeitsfreier Runner mit Nachweis (`--evidence`), CI-Beispiel und bestätigter Ausführung in VS Code.
- Textprüfungen, Symbole, Compiler, Analyzer, Tests, Projektbefehle und manuelle Gates.
</details>

<details>
<summary><b>AL-Entwicklungsregeln</b></summary>

- Versionierte, offline nutzbare Regelbibliothek in jedem Projekt: Stil, Namen, Architektur, Performance, Events, Fehler, Tests, Sicherheit, Upgrade, Übersetzungen, Analyzer, Integration.
- Die Ebene jeder Regel ist gekennzeichnet (Plattform, Empfehlung, Konvention); es sind konfigurierbare Empfehlungen, keine erfundenen Microsoft-Pflichten.
</details>

---

## 6. Was im Projekt entsteht

Nach dem Ergänzen finden Sie, je nach Auswahl, unter anderem:

| Datei oder Ordner | Zweck |
|---|---|
| `AGENTS.md` | Knapper Einstieg und Arbeitsregeln für Coding-Agenten (ein vorhandenes `AGENTS.md` wird nur um einen markierten Block erweitert) |
| `TODO.md` | Hier schreiben Sie Tickets; ein Ticket pro Auftrag |
| `GETTING_STARTED.md` | Kopierprompt für den ersten Auftrag |
| `AGENT_INITIALIZATION.md`, `docs/GAPS.md` | Erkannter Projektstand und offene Punkte |
| `docs/` | Projekt, Architektur, Konventionen, Qualität, AL-Regeln (`docs/engineering/al/`), Modulindex |
| `al-agentura.json` | Spezifikation: was das Projekt ist (Module, Fähigkeiten); von Hand erweiterbar |
| `harness/` | Quality-Gate-Runner und Konfiguration |
| `Test/` | Separate Test-App neben der App (wenn gewählt) |
| `*.code-workspace` | Arbeitsbereich mit App, Test-App und Projektdateien |
| `CLAUDE.md` | Adapter, der auf `AGENTS.md` verweist (wenn gewählt) |

Bei bestehendem Projekt gibt es zuerst Modulindex und Lückenliste. Fachliche Inhalte trägt ein Agent nach Prüfung ein; AL Agentura erfindet keine Fachlichkeit.

---

## 7. Mit einem Coding-Agenten arbeiten

1. **Ticket schreiben:** In `TODO.md` eine Überschrift `## T-001 – Titel` mit Beschreibung und Akzeptanzkriterien.
2. **Kontextpaket erzeugen:** Seitenleiste → **Kontextpaket**. Tickets wählen (das Kontrollkästchen oben wählt alle), betroffene Module prüfen, **Paket erzeugen**.
3. **Übergeben:** **Kurzen Agent-Prompt kopieren** genügt meist, denn der Agent liest `AGENTS.md`, `TODO.md` und die verlinkten Dokumente selbst im Projekt. Das **vollständige Paket** hilft, wenn der Agent keinen Dateizugriff hat. Alternativ der Startprompt aus `GETTING_STARTED.md`.
4. **Ergebnis prüfen:** **Quality Gates** ausführen und **Kontextstand prüfen**.

Ein beauftragtes Ticket umfasst Umsetzung, Tests, Fehlerkorrekturen und Dokumentation. Ein Ticket wird nur auf ausdrückliche Auswahl bearbeitet, nie automatisch die ganze Liste.

---

### Tickets direkt an den Agenten senden
Im Ticketmanagement ein oder mehrere Tickets ankreuzen und **Send to Agent** wählen. AL Agentura prüft Abhängigkeiten, erstellt das Kontextpaket und öffnet eine neue Sitzung des Agenten. Der Status ändert sich erst durch den Agenten.

| Agent | Verhalten |
|---|---|
| Codex | startet selbst |
| GitHub Copilot | sendet selbst; erscheint nach Anmeldung |
| Claude Code | füllt nur vor, Sie drücken Enter |

Grenzen und Versionen: [Modul Agent Dispatch](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/modules/AgentDispatch.md).

## 8. Beispiele und Einstellungen

### Komplexes Beispiel

Abrechnung mit unterschiedlich aufgebauten Modulen: **Angepasst** wählen. Die Spezifikation liegt danach als `al-agentura.json` im Projekt und lässt sich von Hand erweitern; **Projekt verbessern** gleicht sie mit dem Projekt ab.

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

Module ohne Angaben bleiben flach. Technische Werte (Publisher, Version, Runtime, ID-Bereich) kommen aus der `app.json` Ihrer App, nichts wird erfunden.

### Bestehendes Projekt nachrüsten

Seitenleiste → **Projekt verbessern**: Befund lesen → Fähigkeiten wählen → Vorschau → **Fehlende Dateien anlegen**. Enthält ein Projekt eigenen AL-Code, liegen `.al`-Starter als `.al.template` bei; `app.json` wird nie geändert.

### Einstellungen

| Einstellung | Standard | Wirkung |
|---|---|---|
| `alAgentura.context.budgetCharacters` | 60000 | Zeichenbudget für Kontextpakete; Pflichtregeln werden nie gekürzt, bei Überschreitung wird gewarnt |
| `alAgentura.tickets.file` | `TODO.md` | Feste Ticketdatei relativ zum geöffneten Ordner |
| `alAgentura.tickets.prefix` | leer | Präfix neuer Ticketnummern |
| `alAgentura.tickets.numbering` | `local` | Vorgabe der Nummerierung: `local` oder `external` |
| `alAgentura.context.watchDrift` | an | Veraltete Dokumentation im Hintergrund erkennen und in der Statusleiste anzeigen; es wird nichts geändert |

---

## 9. Quality Gates

Seitenleiste → **Quality Gates** oder `node harness/run.mjs --evidence` in der Konsole.

- Compiler und Analyzer der AL Language sowie die passende .NET-Laufzeit werden automatisch gefunden; nötig sind Symbole in `.alpackages`.
- In VS Code zeigt das Panel vor dem Start alle Projektbefehle und den Vertrauenshinweis; erst **Ausführen** startet etwas.
- Ergebnisse stehen im Panel; zu jeder Auffälligkeit gibt es einen Knopf, der die betroffene Datei öffnet.
- AppSource-Projekte melden so lange Analyzer-Fehler, bis die Publisher-Angaben in `app.json` stehen.
- Manuelle Gates werden mit Fingerprint nachgewiesen; siehe `harness/README.md` im Zielprojekt.

---

## 10. Sicherheit und Grenzen

- Schreibvorgänge nur auf lokale `file:`-Ziele, nach Vorschau und Zustimmung. Überschrieben werden nur unveränderte, von AL Agentura erzeugte Dokumente, nach Auswahl und Bestätigung.
- Restricted Mode (nicht vertrauenswürdiger Ordner): Lesen und Textvorlagen; **keine** Programmausführung, Quality Gates sind gesperrt.
- Quality Gates führen Befehle aus der Projektkonfiguration erst nach Bestätigung aus, ohne Shell. Nur für vertraute Projekte bestätigen.
- Keine Telemetrie, keine eigenen Netzwerkzugriffe, keine Agent-Steuerung. Installation von AL Language und Symboldownload erfolgen nur auf Klick über VS Code bzw. Microsoft.
- Die Oberfläche läuft in einer abgeschotteten Webview (strenge Content Security Policy, jede Eingabe wird gegen die angezeigte Seite geprüft).
- Nicht automatisiert geprüft: Business-Central-Client, AL-Tests in einer Sandbox, Windows und Linux.
- AL-Parser, Secret- und Bridge-Prüfung sind Textprüfungen ohne Garantie.

---

## 11. Fehlerbehebung

| Meldung | Ursache und Schritt |
| --- | --- |
| Keine app.json gefunden | Ordner der AL-App öffnen (nicht den übergeordneten); zuerst *AL: Go!* ausführen |
| Karten in der Seitenleiste sind grau | Der Grund steht darunter, meist: kein Projekt geöffnet oder Ordner nicht vertrauenswürdig |
| Gate `blocked`: Compiler oder Analyzer fehlt | AL Language installieren; abweichende Orte über `ALC_DLL`, `AL_EXTENSION_PATH`, `DOTNET_PATH` |
| Gate `blocked`: Symbole fehlen | „AL: Download symbols“ je App |
| `alc` startet nicht | Benötigte .NET-Laufzeit installieren |
| Vorschau: „Konflikte im Plan“ | Datei oder Ordner mit abweichender Art oder Schreibweise zuerst klären |
| Vorschau veraltet | Das Projekt hat sich seit der Vorschau geändert; Vorschau neu berechnen, es wurde nichts geschrieben |
| Spezifikation abgelehnt | Die Meldung nennt das Feld; nur `schemaVersion` 1 |

Fehler und Vorschläge: [GitHub Issues](https://github.com/samdadaa/al-agentura/issues). Bitte keine Tokens, Secrets oder Kundendaten anhängen.

---

## 12. Dokumentation

| Thema | Datei |
| --- | --- |
| Konzept und Nicht-Ziele | [KONZEPT.md](https://github.com/samdadaa/al-agentura/blob/HEAD/KONZEPT.md) |
| Aufgaben und Status (V2) | [TODO2.md](https://github.com/samdadaa/al-agentura/blob/HEAD/TODO2.md), [Nachbesserung](https://github.com/samdadaa/al-agentura/blob/HEAD/TODO2_FIX.md) |
| Oberfläche | [TODO_UI.md](https://github.com/samdadaa/al-agentura/blob/HEAD/TODO_UI.md), [docs/modules/UI.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/modules/UI.md), [ADR 0009](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/architecture/adr/0009-cockpit-ui.md) |
| Ticketverwaltung | [docs/modules/Tickets.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/modules/Tickets.md), [ADR 0010](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/architecture/adr/0010-ticket-management.md) |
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

---

## 13. Entwicklung und Tests

```bash
npm ci
npm run compile
npm test               # Kompilieren + Node-Unit-Tests
npm run test:host      # echter VS-Code-Host (VS Code erforderlich)
npm run verify         # vollständiger Qualitätslauf inkl. Paketprüfung
npm run package        # VSIX erstellen
npm run clean:release  # generierte Artefakte und alte VSIX entfernen
```

Mit **F5** startet der Extension Development Host. Entwicklung mit Node.js ab 22.

## Lizenz

[MIT](https://github.com/samdadaa/al-agentura/blob/HEAD/LICENSE) – Copyright © 2026 Samer Dadah.
