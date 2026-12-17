# Modul Tickets

| Pfad | Aufgabe |
|---|---|
| `src/core/tickets/model.ts`, `schema.ts` | Datenmodell, Vokabular, JSON-Schema und Prüfung |
| `src/core/tickets/numbering.ts` | Präfix, nächste Nummer, externe ID, Duplikate |
| `src/core/tickets/input.ts` | Zeilen → Checklistenpunkte; Freitext absichern |
| `src/core/tickets/parser.ts` | Tickets, Abschnitte, Fortschritt, Schreibweise der Datei |
| `src/core/tickets/markdown.ts`, `edit.ts` | Generator, Anhängen, gezieltes Ändern |
| `src/core/tickets/view.ts` | Abschnitte und Checkboxen für die Detailansicht |
| `src/core/tickets/merge.ts` | Zusammenführen von Formular und Datei je Feld |
| `src/core/tickets/templates.ts` | Standardlisten für Tests und Abnahme |
| `src/core/tickets/format.ts` | Formatregeln für Agenten: Dateikommentar und `AGENTS.md`-Abschnitt |
| `src/core/ui/tickets.ts` | Seiten: Übersicht, Details und Formular |
| `src/generation/ticketFile.ts` | Lesen/Schreiben mit Konfliktschutz |
| `src/workspace/ticketProject.ts` | Suche aller Ticketdateien, aktive Datei, Modus, Projektmerkmale |
| `src/commands/tickets.ts` | Panel-Ablauf, Befehle, Dateibeobachtung |

Ablauf und Regeln: [README, Ticketverwaltung](../../README.md), Entscheidungen: [ADR 0010](../architecture/adr/0010-ticket-management.md).

Tests: `tests/tickets.test.cjs` (rein), `tests/host/tickets.cjs` (echtes VS Code).
