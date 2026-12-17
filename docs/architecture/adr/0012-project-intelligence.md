# ADR 0012: Project Intelligence ohne gespeicherten Index und ohne eigenen MCP-Server

Status: vorgeschlagen (2026-12-17), Abnahme durch den Nutzer offen.

## Entscheidung
- Der Projektindex bleibt flüchtig und wird je Übergabe neu gebaut (`analysis/indexProject.ts`).
- Kein gespeicherter Index, kein Cache, keine lokalen Instructions-Dateien, kein Panel-Bereich.
- Kein Agentura-MCP-Server; der Microsoft-AL-MCP wird nicht gestartet oder registriert.
- Das Kontextpaket nennt nur noch ticketbezogene Einstiegspunkte (`core/context/relevance.ts`).
- Copilot wird auf die AL-Sprachwerkzeuge hingewiesen, wenn sie vorhanden sind.

## Ergänzung 2026-12-17
Der laufende AL-Sprachserver liefert Referenzen samt Subscribern in unter 0,1 s; das Kontextpaket fragt ihn nach den Nutzern der Einstiegsobjekte (`analysis/relatedFiles.ts`), ohne zweiten Prozess. Die Untersuchung zu Index und MCP ist pausiert, die Punkte oben sind damit vorläufig. Messwerte in `TODO_PROJECT_INTELLIGENCE.md`.

## Ergänzung 2026-12-17: Standardobjekte aus dem laufenden AL-Sprachdienst

Das Kontextpaket prüft die aus den Ticketbegriffen abgeleiteten Base-App-Objekte über die `al-preview`-Ansicht der AL-Extension (nur Tabellen und Seiten mit bekannter Nummer). Bestätigt ist ein Objekt nur bei passendem Objektkopf; genannt werden höchstens drei Events, die es mit einem anderen Ticketobjekt verbinden. Alles andere bleibt als „nicht bestätigt“ gekennzeichnet. Es wird nichts gespeichert oder geschrieben, kein Prozess gestartet; im Speicher bleiben nur Event-Signaturen (30 Minuten).

Grenzen: Die App muss in einem Workspace-Ordner mit `app.json` liegen; der erste Zugriff auf große Objekte dauert 10–36 s (Wartezeit im Paket höchstens 5 s); die Nummernliste ist bewusst klein; `al-preview` ist keine dokumentierte Schnittstelle der AL-Extension und kann sich ändern (dann: „nicht bestätigt“).

**Kein eigener MCP-Server:** Was das Paket braucht, liefern die VS-Code-Provider des ohnehin laufenden Sprachdienstes. Ein eigener Server brächte Tool-Definitionen in jede Anfrage, Einrichtung je Agent und einen weiteren Prozess, ohne nachgewiesenen Vorteil. Verworfen ebenso: persistenter Index und Workspace-Symbolsuche (findet `Item`/`Sales Line` nicht). Kein neuer Agenten-Benchmark ohne Freigabe.

## Gründe (Messungen)
- Lesen und Parsen dauern 22–106 ms (59–366 AL-Dateien). Ein Speicher brächte nichts, könnte aber veralten.
- AL MCP: 1,3 GB RAM je Prozess, 37.203 Zeichen Tool-Definitionen, erste Suche 4–10 s. Die AL-Extension gibt Copilot dieselbe Suche bereits aus dem laufenden Sprachserver.
- Codex-Vergleich (gpt-6.1-sol, medium, nur Analyse, Startwerk AL-014 und AL-027), Mittel je Lauf:

| Variante | Läufe | Eingabe-Token | davon ungecacht | Dauer | Wiedergefundene Kerndateien AL-014 / AL-027 |
|---|---|---|---|---|---|
| A: bisheriges Paket | 4 | 260.208 | 49.309 | 65 s | 98 % / 84 % |
| B: kurze Liste | 4 | 239.158 | 39.208 | 69 s | 77 % / 93 % |
| B2: kurze Liste mit Hinweis „unvollständig“ und Skripten | 4 | 295.043 | 50.394 | parallel zu 4, nicht vergleichbar | 100 % / 89 % |
| C: MCP-Werkzeug | 4 | 227.835 | 47.162 | 59 s | 91 % / 75 % |

„Kerndateien“: von mindestens der Hälfte der Läufe A–C genannt; kein fachlich geprüfter Maßstab.

C bringt gegenüber B keinen belastbaren Vorteil. Die Schwankung zwischen Läufen ist so groß wie die Unterschiede.
**Eine Ersparnis beim Gesamtverbrauch ist nicht nachgewiesen.** Die Zielwerte (−20 % Token, −15 % Dauer, −30 % Zugriffe) sind nicht erreicht.
Belegt ist nur der kleinere Startprompt: Median 18.394 → ca. 4.500–6.300 Zeichen (Startwerk).

## Verbrauchstreiber
Codex liest selbst nach: AGENTS.md, ganze Dokumente und große Teile von TODO.md (bis 125.000 Zeichen in einem Aufruf), weil die Projektregeln Pflichtlektüre verlangen. Agentura überstimmt diese Regeln nicht.

## Neu bewerten, wenn
der Indexaufbau an einem echten Projekt spürbar wird (> 1 s), ein Agent die AL-Werkzeuge ohne eigenen Prozess nicht nutzen kann und ein Implementierungsvergleich einen Vorteil zeigt.
