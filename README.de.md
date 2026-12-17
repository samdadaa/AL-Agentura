<div align="center">

[English](https://github.com/samdadaa/al-agentura/blob/HEAD/README.md) · **Deutsch**

<img src="https://github.com/samdadaa/al-agentura/raw/HEAD/assets/Logo.png" alt="AL Agentura Logo" width="160">

# AL Agentura

![Version](https://img.shields.io/badge/version-2.2.0-0A9E91?style=flat-square)
![VS Code](https://img.shields.io/badge/VS%20Code-%E2%89%A5%201.90-007ACC?style=flat-square)
![Business Central](https://img.shields.io/badge/Dynamics%20365-Business%20Central-1D2470?style=flat-square)
![Lizenz](https://img.shields.io/badge/license-MIT-2EA043?style=flat-square)

**Vom Ticket zum geprüften AL-Code: Projektstruktur, gezielter Kontext, Übergabe an den Agenten und Quality Gates für Microsoft Dynamics 365 Business Central, direkt in VS Code.**

</div>

## Warum AL Agentura?

Ein Coding-Agent arbeitet nur dann gut, wenn das Projekt ihm sagt, wohin etwas gehört, welche Regeln gelten, was die Aufgabe ist und wie das Ergebnis geprüft wird. Ohne das erklären Sie in jeder Sitzung dasselbe, der Agent liest weit mehr als nötig, und es ist schwer zu erkennen, was wirklich geprüft wurde.

AL Agentura legt diese Vorbereitung in Ihr AL-Projekt und hält sie nutzbar:

| Ihr Nutzen | Wodurch |
| --- | --- |
| **Weniger manuelle Vorbereitung** | Struktur, AL-Standards, Agent-Anweisungen, Ticketdatei und automatische Prüfungen werden nach einer Vorschau erzeugt |
| **Schnellerer Einstieg des Agenten in Bestandsprojekte** | das Projekt wird lokal analysiert; Modulindex und Lückenliste zeigen dem Agenten den Stand |
| **Kontext passend zum Ticket** | das Kontextpaket nennt die Regeln, Dokumente, Objekte und Einstiegspunkte, die zum Ticket gehören |
| **Weniger unnötiges Lesen** | Dokumente werden genannt statt kopiert, gleiche Abschnitte erscheinen einmal; das kann den Token-Verbrauch senken |
| **Nachvollziehbare Agent-Aufträge** | Tickets mit Anforderungen, Testcheckliste, Abnahme und Nachweisen in einer einfachen Markdown-Datei |
| **Kein Kopieren und Einfügen** | Tickets gehen aus der Liste direkt in eine neue Agent-Sitzung |
| **Einheitliche AL-Standards** | eine versionierte Regelbibliothek in jedem Projekt, offline nutzbar |
| **Prüfungen, die zur Änderung passen** | Quality Gates bewerten, was das Ticket geändert hat, und halten den Nachweis fest |
| **Sicher in gewachsenen Projekten** | vorhandene Dateien werden nicht überschrieben; Sie sehen jede Änderung vorher |

Die Extension enthält **keine KI**, braucht **kein Konto**, sendet **keine Telemetrie** und startet **keinen eigenen Server**. Die Analyse läuft lokal. Text verlässt Ihren Rechner nur über den Agenten, den Sie wählen.

## So arbeiten Sie damit

| Schritt | Was passiert | Wer |
| --- | --- | --- |
| **1. Projekt vorbereiten** | Ordner, Regeln, Anleitungen für den Agenten und Prüfungen werden in Ihr AL-Projekt ergänzt | AL Agentura, nach Ihrer Bestätigung |
| **2. Aufgabe beschreiben** | Sie legen ein Ticket mit Titel und Anforderungen an | Sie |
| **3. An den Agenten übergeben** | AL Agentura stellt zusammen, was zu dieser Aufgabe gehört, und öffnet eine neue Agent-Sitzung | AL Agentura, auf Ihren Klick |
| **4. Umsetzen** | Code, Tests und Dokumentation | Ihr Coding-Agent |
| **5. Prüfen** | automatische Prüfungen laufen, das Ergebnis wird festgehalten | Sie oder der Agent |
| **6. Abnehmen** | Sie sehen sich das Ergebnis an und setzen das Ticket auf *Erledigt* | Sie |

## Schnellstart: neues AL-Projekt

Voraussetzungen: VS Code ab 1.90 und die Microsoft-Extension **AL Language**. Wer die Prüfungen auf der Kommandozeile ausführt, braucht zusätzlich Node.js 20 oder neuer.

1. **AL-Projekt anlegen** mit **AL: Go!** von Microsoft (`Cmd/Strg + Umschalt + P`). AL Agentura legt die App nicht selbst an. Für eine eigene Test-App geben Sie als Pfad `<Projektname>/App` an, damit die Test-App daneben entstehen kann.
2. Das Symbol **AL Agentura** in der Activity Bar anklicken → **Projekt ergänzen**. Projekttyp, Module und Fähigkeiten wählen, Vorschau prüfen, **Fehlende Dateien anlegen** bestätigen.
3. **AL: Download symbols** je App, dann **Bereitschaft prüfen**.
4. **New Ticket**: Titel und Anforderungen eingeben.
5. In **Ticket Management** das Ticket ankreuzen und **Send to Agent** wählen.
6. **Quality Gates** ausführen, Ergebnis prüfen und den Status setzen.

## Schnellstart: bestehendes AL-Projekt

1. Den Ordner Ihrer AL-App (mit `app.json`) in VS Code öffnen.
2. **Projekt ergänzen** legt nur an, was fehlt. Vorhandene Dateien bleiben bytegleich, eine vorhandene `AGENTS.md` wird nur um einen markierten Block ergänzt, `app.json` und `launch.json` werden nicht geändert.
3. `docs/GAPS.md` und den Modulindex lesen. Fachwissen wird nicht erfunden; ergänzen Sie es selbst oder lassen Sie es Ihren Agenten tun und prüfen Sie das Ergebnis.
4. Später rüstet **Projekt verbessern** weitere Fähigkeiten, Module oder Agent-Adapter nach.
5. Weiter mit einem Ticket wie oben.

## Funktionen

### Projekt aufbauen und erweitern

- **Projekt ergänzen:** ein geführtes Panel für Projekttyp (*Standard*, *Modular* oder *Individuell*), Module, Objekttypen, Fähigkeiten, Projektaufnahme und Test-App, danach Vorschau, Ausführung und Ergebnis.
- **Wählbare Fähigkeiten:** JavaScript-ControlAddIn mit vollständigem Startpaket und Oberflächenprüfungen, API, Berichte, Übersetzungen, Hintergrundprozesse, getrennte Test-App, UI-Tests, Testdatenstrategie, CI-Beispiel, automatische Prüfungen.
- **Workspace einrichten:** eine `*.code-workspace` mit App, Test-App und Projektdateien.
- **Agent-Dateien:** `AGENTS.md`, `GETTING_STARTED.md`, Hinweise zur Initialisierung und auf Wunsch Adapter für Claude Code (`CLAUDE.md`) und GitHub Copilot.
- **Bereitschaft prüfen:** was bis zum ersten Build fehlt (Projekt, AL Language, Konfiguration, Verbindung, Symbole, Compiler, .NET), mit dem nächsten Schritt als Knopf.
- **Projekt verbessern:** Befunde mit Begründung, dann additive Ergänzungen für bestehende Projekte.
- **AL-Entwicklungsstandards:** Stil, Benennung, Architektur, Performance, Events, Fehler, Tests, Sicherheit, Upgrade, Übersetzungen, Analyzer und Integration. Jede Regel ist als Plattformregel, Empfehlung oder Konvention gekennzeichnet.
- **Mehrere Apps:** App und Test-App, Monorepos mit gemeinsamen Regeln und mehreren Ticketdateien.

### Tickets verwalten

- Ein Formular für neue Tickets; Pflicht sind nur Titel und Anforderungen. Nummer, Datum, Status, Test- und Abnahmecheckliste werden passend zum Projekt erzeugt.
- Liste mit Suche, Filtern (Status, Priorität, Datum), Fortschritt und direktem Statuswechsel; Löschen nach Bestätigung.
- Detailansicht mit Checkboxen; Änderungen durch Agenten, Git oder Editor erscheinen von selbst, widersprüchliche Bearbeitungen werden nie still überschrieben.
- Lokale Nummerierung oder externe Nummern (zum Beispiel aus Azure DevOps).
- **Hinweise auf Widersprüche:** Sie werden angezeigt, etwa *Erledigt* mit offenen Akzeptanzpunkten, zwei Nachweisabschnitte in einem Ticket oder eine angehakte Kompilierung ohne Nachweis. Geändert wird nichts automatisch.
- Die Ticketdatei ist die einzige Datenquelle, in einfachem Markdown, auch ohne Extension lesbar.

### Kontext passend zur Aufgabe

Statt dem Agenten das ganze Projekt zu geben, stellt AL Agentura zu jedem Ticket ein **Kontextpaket** zusammen. Sie können es vorher ansehen und kopieren.

- Es nennt nur die Regeln, Dokumente, Objekte und Dateien, die zur Aufgabe passen.
- Es berücksichtigt die Art der Aufgabe, zum Beispiel reine Dokumentation oder eine Änderung ohne Oberfläche.
- Es richtet sich nach dem Status: Ein offenes Ticket wird umgesetzt, ein Ticket in Prüfung wird geprüft und nicht neu gebaut.
- Fehlt etwas Nötiges, etwa Symbole oder eine Test-App, steht das im Paket.
- Mit installierter **AL Language** findet es zusätzlich verwandte Stellen, etwa Aufrufer, Event-Subscriber und Tests.

### Tickets an den Agenten senden

Tickets im **Ticket Management** ankreuzen und **Send to Agent** wählen. Hängen Tickets voneinander ab, wird die Reihenfolge beachtet.

| Agent | Verhalten | Voraussetzung |
| --- | --- | --- |
| **Codex** (OpenAI) | startet selbst | Extension installiert |
| **GitHub Copilot** | startet selbst | angemeldet, VS Code ab 1.102 |
| **Claude Code** | füllt die Eingabe vor; Sie drücken Enter | Extension installiert |

Mit anderen Agenten kopieren Sie den Auftrag. Den Ticketstatus ändern nur Sie oder der Agent.

### Automatische Prüfungen (Quality Gates)

- Geprüft werden Dateien, Objekt-IDs und Namen, Symbole, Kompilierung, Analyzer, Tests und eigene Befehle Ihres Projekts.
- **Passend zur Änderung:** Hält der Agent vor der Arbeit den Ausgangsstand fest, werden nur die Prüfungen ausgeführt, die zu den Änderungen des Tickets passen. Ältere, noch nicht committete Änderungen werden davon getrennt. Committen müssen Sie dazwischen nicht.
- **Klare Ergebnisse:** bestanden, fehlgeschlagen, blockiert (zum Beispiel weil ein Werkzeug fehlt) oder nicht zutreffend. Was nicht geprüft wurde, gilt nie als bestanden.
- Nutzbar in VS Code, auf der Kommandozeile und in CI.

### Projekt aktuell halten

- **Kontextstand prüfen:** findet veraltete erzeugte Dokumentation und Kontextpakete; in Arbeitsbereichen mit einem Ordner erscheint ein Hinweis in der Statusleiste.
- **Sichere Aktualisierung:** Nur unveränderte erzeugte Dateien werden aktualisiert, nach Auswahl, Vergleich und Bestätigung, mit Protokoll. Selbst bearbeitete Dateien sind geschützt.
- **Prüfungen aktualisieren** nach derselben Regel; eigene Prüfungen, Befehle und Tests bleiben erhalten.
- **Sprachen:** Oberfläche auf Deutsch oder Englisch, nach der Anzeigesprache von VS Code. Ein Projekt behält die Sprache seiner Dokumente und Tickets, auch wenn eine Kollegin oder ein Kollege eine andere Anzeigesprache nutzt.

## Was in Ihrem Projekt entsteht

| Datei oder Ordner | Zweck |
| --- | --- |
| `AGENTS.md` | Einstieg und Arbeitsregeln für Coding-Agenten |
| `TODO.md` | Tickets |
| `GETTING_STARTED.md`, `AGENT_INITIALIZATION.md` | Kopierprompt und erkannter Projektstand |
| `docs/` | Projekt, Architektur, Konventionen, Qualität, AL-Regeln, Modulindex, Lücken |
| `al-agentura.json` | Spezifikation des Projekts: Module, Fähigkeiten, Sprache |
| `harness/` | die automatischen Prüfungen und ihre Einstellungen |
| `Test/`, `*.code-workspace` | Test-App und Arbeitsbereich (falls gewählt) |

Welche Dateien entstehen, hängt von Ihrer Auswahl ab; die Vorschau zeigt sie vorher.

## Befehle und Einstellungen

| Befehl | Zweck |
| --- | --- |
| **AL Agent: Start** | Seitenleiste von AL Agentura öffnen |
| **AL Agent: Complete AL Project** | Struktur, Regeln und Prüfungen ergänzen |
| **AL Agent: Check Readiness** | was bis zur Entwicklung fehlt |
| **AL Agent: Improve Project** | Fähigkeiten, Module, Adapter nachrüsten |
| **AL Agent: New Ticket** | Ticket anlegen |
| **AL Agent: Ticket Management** | Tickets bearbeiten und an einen Agenten senden |
| **AL Agent: Create Context Package** | Kontext oder Prompt für Tickets |
| **AL Agent: Check Context Drift** | veraltete Dokumentation finden und aktualisieren |
| **AL Agent: Run Quality Gates** | Prüfungen ausführen |

| Einstellung | Standard | Wirkung |
| --- | --- | --- |
| `alAgentura.context.budgetCharacters` | 60000 | Budget für Kontextpakete; Pflichtregeln werden nie gekürzt |
| `alAgentura.context.watchDrift` | an | Hinweis in der Statusleiste bei veralteter Dokumentation |
| `alAgentura.tickets.file` | `TODO.md` | Ticketdatei relativ zum geöffneten Ordner |
| `alAgentura.tickets.prefix` | leer | Präfix neuer Ticketnummern |
| `alAgentura.tickets.numbering` | `local` | `local` oder `external` |

## Sicherheit

- Geschrieben wird nur in lokale Ordner, nach Vorschau und Zustimmung.
- Im eingeschränkten Modus läuft kein Programm, und nichts wird an einen Agenten übergeben.
- Quality Gates führen Projektbefehle nur nach Bestätigung und ohne Shell aus. Bestätigen Sie nur bei Projekten, denen Sie vertrauen.
- Keine Telemetrie und kein eigener Netzwerkzugriff.

## Gut zu wissen

- **Prüfen Sie das Kontextpaket.** Die Art der Aufgabe wird an Stichwörtern erkannt. Bei ungewöhnlichen Formulierungen können Regeln oder Checklisten zu viel oder zu wenig sein.
- **Symbole laden.** Ohne Symbole und ohne AL Language findet AL Agentura weniger passende Stellen.
- **Deutsche Tickets, englische Objektnamen:** Nennen Sie die Objekte beim Namen, dann ist das Paket genauer.
- **Berechtigungen:** AL Agentura sagt dem Agenten, dass er im Projekt bleiben soll, kann ihn aber nicht sperren. Dafür sind die Berechtigungen Ihres Agenten zuständig.
- **Im Team:** Nutzen Sie dieselbe Version. Versionen vor 2.2.0 können neu angelegte Projekte nicht lesen.

## Fehlerbehebung

| Meldung | Ursache und Schritt |
| --- | --- |
| Keine app.json gefunden | den Ordner der AL-App öffnen; zuerst *AL: Go!* ausführen |
| Karten in der Seitenleiste sind grau | der Grund steht auf der Karte, meist kein Projekt geöffnet oder Ordner nicht vertrauenswürdig |
| Gate `blocked`: Compiler oder Analyzer fehlt | AL Language installieren; andere Orte über `ALC_DLL`, `AL_EXTENSION_PATH`, `DOTNET_PATH` |
| Gate `blocked`: Symbole fehlen | „AL: Download symbols“ je App ausführen |
| Vorschau: Konflikte im Plan | die Datei oder den Ordner mit abweichendem Typ oder abweichender Schreibweise klären |
| Vorschau veraltet | das Projekt hat sich geändert; Vorschau neu berechnen, es wurde nichts geschrieben |

Fehler und Vorschläge: [GitHub Issues](https://github.com/samdadaa/al-agentura/issues). Bitte keine Tokens, Geheimnisse oder Kundendaten anhängen.

## Weitere Informationen

Was sich geändert hat, steht im [Changelog](https://github.com/samdadaa/al-agentura/blob/HEAD/CHANGELOG.md) (Englisch).

## Lizenz

[MIT](https://github.com/samdadaa/al-agentura/blob/HEAD/LICENSE) – Copyright © 2026 Samer Dadah.
