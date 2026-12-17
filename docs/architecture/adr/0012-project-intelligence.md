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

Das Kontextpaket prüft die aus den Ticketbegriffen abgeleiteten Base-App-Objekte mit dem Werkzeug `al_symbolsearch` der Microsoft-AL-Extension, aufgerufen über die dokumentierte VS-Code-API `vscode.lm.invokeTool` (nur lokale Symbole, `source: workspace`). Bestätigt ist ein Objekt nur bei exaktem Namen, Art und App-ID der Base Application; genannt werden höchstens drei Events (an `local procedure On…` erkannt). Alles andere bleibt mit Grund als „nicht bestätigt“ gekennzeichnet. Die Integration steckt vollständig in `analysis/standardObjects.ts`; fehlt das Werkzeug, ändert sich sein Format oder antwortet es nicht, entsteht das Paket ohne Bestätigung. Die frühere `al-preview`-Lösung (undokumentiert, Nummernliste) ist ersetzt.

Grenzen: Die App muss in einem Workspace-Ordner mit `app.json` liegen. Beim ersten Zugriff indiziert der Sprachdienst (gemessen rund 14 s); beim Öffnen der Ticketverwaltung oder des Kontextpakets wird das angestoßen, gewartet wird höchstens 8 s. `vscode.lm` gibt es nicht in VS Code 1.90; die aktuelle AL-Extension verlangt ohnehin 1.100. Cache: höchstens 40 Antworten, 10 Minuten, nur im Speicher; leere oder fehlerhafte Antworten werden nicht behalten.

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

## Ergänzung 2026-12-17: Geltungsbereich bei mehreren Apps

Der gewählte Ordner bestimmt die Ticketliste und die App, nicht die Grenze der Regeln. `analysis/projectScope.ts` sucht höchstens vier Ebenen nach oben und nur dort, wo ein Zusammenhang belegt ist: `al-agentura.json` nennt den Ordner als App, gemeinsames Git-Repository oder geöffneter Workspace-Ordner. Eine Spezifikation, die den Ordner nicht nennt, begrenzt die Suche. Nachbarordner werden nie gelesen. Aus dem Projekt fließen nur die gewählte App, ihre Abhängigkeiten im Projekt und direkt abhängige Apps (Tests) ein. Pfade sind relativ zum Projektstamm, ohne absolute lokale Pfade.

Die Symbolsuche der AL-Extension lässt sich nicht auf eine App beschränken. Sind weitere AL-Projekte im Fenster offen, wird nur bestätigt, wenn alle dieselbe `application`-Version haben und die gewählte App eigene Base-Application-Symbole besitzt.
