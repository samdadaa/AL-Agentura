# ADR 0010 – Integrierte Ticketverwaltung (V2-084)

**Status:** umgesetzt, Benutzerabnahme offen · **Datum:** 16.12.2026

## Kontext
Tickets wurden von Hand in Markdown geschrieben. V2-084 verlangt ein Formular im Panel, Speichern ohne Bestätigung und Markdown als einzige Datenquelle.

## Entscheidungen
1. **Markdown bleibt die Wahrheit.** `TicketData` (JSON-Schema in `core/tickets/schema.ts`, Version 1) lebt nur im Speicher.
2. **Struktur der vorhandenen Dateien:** `## ID — Titel`, Metadatenzeilen mit Zeilenumbruch, `###`-Abschnitte, `---`. Sprache, Status-, Prioritäts- und Datumsschreibweise sowie Titeltrennzeichen folgen der Datei; in einer leeren Datei gilt deutsch mit *Open*/*Normal* (Vorgabe V2-084).
3. **Konfiguration als VS-Code-Ressourceneinstellung** (`alAgentura.tickets.*`), Panelauswahl im Workspace-Zustand. `al-agentura.json` bleibt unverändert: Ihr Schema lehnt unbekannte Felder ab, ältere Versionen könnten sie sonst nicht mehr lesen.
4. **Bearbeiten ist chirurgisch:** Nur geänderte Werte werden ersetzt; unbekannte Abschnitte und unveränderte Bytes bleiben. Abschnitte, die das Formular nicht verlustfrei abbilden kann, sind dort gesperrt.
5. **Keine Bestätigung beim Anlegen.** Der Klick auf *Create Ticket* ist die Zustimmung (ausdrückliche Anforderung; Vorrang vor der Vorschau-Regel in AGENTS.md §4). Die Vorschau ist freiwillig und nutzt denselben Generator.
6. **Konflikte:** ungespeicherter Editorstand → nicht schreiben; Datei zwischenzeitlich geändert → neu ableiten; bearbeitetes Ticket geändert → abbrechen. Eingaben bleiben jeweils erhalten.

## Verworfen
- *In das offene Dokument einfügen und speichern:* würde ungespeicherte Änderungen des Nutzers ungefragt mitspeichern.
- *Eigene JSON-Ablage:* zweite Datenquelle.
- *Duplikatprüfung als neues Quality Gate:* ändert den in Projekte kopierten Runner; die Prüfung sitzt in der Projektindizierung und in der Ticketübersicht.

## Konsequenzen
- Kontextpaket und Drift lesen die eingestellte Ticketdatei.
- `workspace.fs` kennt kein atomares Vergleichen-und-Schreiben; ein winziges Zeitfenster bleibt.

## Ergänzung V2-085 (16.12.2026)
- **Drei-Wege-Vergleich je Feld** ersetzt „jede fremde Änderung am Ticket ist ein Konflikt“: Basis ist der Stand, mit dem das Formular gefüllt wurde. Fremde Häkchen werden auch in eine selbst geänderte Liste übernommen, solange der Punkt nicht umformuliert wurde. Überschreiben nur ausdrücklich.
- **Checkboxen** werden über Abschnitt, Text und Vorkommen erkannt, nicht über Zeilennummern. Die Aktion nennt den Zielzustand; ein veralteter oder doppelter Klick kehrt nichts um.
- **Status/Priorität in den Details:** Abbruch, wenn der Wert in der Datei nicht mehr dem angezeigten entspricht.
- **Nicht geschlossener Codeblock:** Es wird gewarnt und nicht geschrieben.
- **Dateibeobachtung liest nur**, daher keine Synchronisierungsschleife.

## Ergänzung V2-086 (16.12.2026)
- **Monorepo:** Ticketdateien werden bis acht Ebenen tief gesucht (höchstens 4000 Ordner, ohne versteckte Ordner, `node_modules`, Ausgabeordner, Verknüpfungen). Gezeigt wird immer genau eine Datei; Nummern gelten je Datei.
- **Ticketformat:** Alte Schreibweisen (z. B. `###`-Tickets) werden nicht erkannt und nicht umgeschrieben; stattdessen wird das Format für Agenten hinterlegt. An eine vorhandene `AGENTS.md` wird nur nach Vorschau angehängt, nie in eine unverändert erzeugte.
