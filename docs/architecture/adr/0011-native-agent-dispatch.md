# ADR 0011 – Übergabe von Tickets an installierte Agenten

**Status:** umgesetzt, Benutzerabnahme offen · **Datum:** 17.12.2026

## Kontext
Kontextpakete mussten von Hand in den Chat eines Agenten kopiert werden. Verlangt ist: Tickets auswählen, „Send to Agent“, neue Sitzung in der Oberfläche des Agenten, automatisch abgesendet.

## Entscheidungen
1. **Kein Agenten-Orchestrator.** AL Agentura übergibt einmalig einen Text an eine installierte Extension. Keine eigene Laufzeit, kein Chat, keine LLM-API, keine CLI, keine Zwischenablage, keine simulierten Eingaben. Die ausdrückliche Anforderung erweitert insoweit AGENTS.md §1.
2. **Nur Befehle der Agenten**, je Agent ein Sender (`src/agents/adapters.ts`) und ein Eintrag in `core/agents/model.ts`.
3. **Zwei Stufen:** `auto` sendet selbst, `prefill` füllt nur vor und heißt auch so. Eine `prefill`-Übergabe wird nie als gestartet gemeldet und nie einem `auto`-Agenten vorgezogen.
4. **Dasselbe Kontextpaket** wie manuell (`buildContextPackage`), mit Option `reference`: Dokumente werden benannt statt eingebettet; was der Agent selbst lädt, entfällt.
5. **Der Status bleibt.** Die Übergabe liest die Ticketdatei nur. „In Progress“/„In Review“ setzt der Agent; „Done“ die Benutzerabnahme.
6. **Doppelte Läufe:** Sperre während der Übergabe, danach 10 Minuten lang nur mit zweitem ausdrücklichem Klick („Erneut“).

## Verworfen
- *CLI oder Headless:* keine Verfolgung in der originalen Oberfläche.
- *Tastatursimulation, Zwischenablage, interne Datenbanken:* ausdrücklich ausgeschlossen.
- *Claude Code automatisch absenden:* es gibt keine Schnittstelle dafür.

## Konsequenzen
- Die Befehle der Agenten sind keine zugesagten APIs. Fehlt einer, wird der Agent mit Begründung deaktiviert; ein Update kann eine Anpassung nötig machen.
- Codex meldet keinen Start zurück; die Meldung sagt das.
