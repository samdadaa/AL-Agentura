# Modul Agent Dispatch

Tickets aus dem Ticketmanagement an Codex, GitHub Copilot oder Claude Code übergeben. Entscheidungen: [ADR 0011](../architecture/adr/0011-native-agent-dispatch.md).

## Aufbau
| Datei | Aufgabe |
|---|---|
| `core/agents/model.ts` | Agentenliste, Erkennung aus installierten Extensions und Befehlen, Vorauswahl, Beschriftung (pur) |
| `core/agents/dispatch.ts` | Auswahl prüfen, Reihenfolge nach Abhängigkeiten, Arbeitsregeln (pur) |
| `agents/adapters.ts` | Erkennung mit Cache, ein Sender je Agent |
| `commands/context.ts` `agentPackage` | vorhandenes Kontextpaket |
| `commands/tickets.ts` `handOver` | Ablauf, Doppelschutz, Meldung |

Weiterer Agent: ein Eintrag in `DEFINITIONS`, ein Sender in `SENDERS`.

## Agent Compatibility Matrix
Stand 17.12.2026, macOS, VS Code 1.147.0.

| Agent | Geprüfte Version | Stufe | Schnittstelle | Neue Sitzung | Automatisch abgesendet | Rückmeldung | Praktisch geprüft |
|---|---|---|---|---|---|---|---|
| Codex (`openai.chatgpt`) | 26.51212.42035 | vollständig | `chatgpt.implementTodo` | ja, neuer Thread | ja | keine | **ja**: zwei Tickets aus dem Panel, beide bearbeitet, Verlauf in Codex sichtbar |
| GitHub Copilot (`GitHub.copilot-chat`) | 0.75.0 | vollständig | `workbench.action.chat.newChat`, `…chat.open` | ja, neuer Chat | ja | Ergebnis der Antwort | **ja**: Test durch den Benutzer mit eigener Anmeldung (17.12.2026) |
| Claude Code (`anthropic.claude-code`) | 2.1.347 | eingeschränkt | `claude-vscode.primaryEditor.open` | ja, neuer Tab | **nein**, Enter durch den Nutzer | keine | ja: neuer Tab mit vollständigem Prompt, nichts gesendet |
| andere | – | nicht unterstützt | – | – | – | – | – |

Einschränkungen:
- **Codex** stellt dem Text eine eigene Vorlage voran („Kommentar ersetzen, auf Geschwindigkeit optimieren“). Ein Vorspann hebt sie auf; im Verlauf bleibt sie sichtbar. Der Befehl ist nicht dokumentiert. Benötigt einen lokalen Dateipfad.
- **Copilot** wird von VS Code erst nach Anmeldung als Extension geführt und erscheint vorher nicht in der Auswahl. Benötigt VS Code 1.102 oder neuer.
- **Claude Code:** Auch `vscode://anthropic.claude-code/open?prompt=` füllt nur vor.
- Remote, Mehrfach-Workspace und Windows/Linux sind für die Übergabe nicht praktisch geprüft.
- Im eingeschränkten Modus wird nichts übergeben.

## Prompt-Größe
Messung mit drei Beispieltickets und Dokumenten aus diesem Repository: manuelles Kontextpaket 10 262 Zeichen, Übergabe 1 623 Zeichen (geschätzt 2 566 zu 406 Token, 4 Zeichen je Token). Das ist **nur die Prompt-Größe**: Pflichtdokumente liest der Agent nach. Sicher entfallen die Instruktionen, die er ohnehin lädt, und doppelte Abschnitte mehrerer Tickets. Echte Verbrauchsdaten liefert keine der Schnittstellen.

## Manueller E2E-Test
1. Repository in VS Code öffnen, `F5` (Extension Development Host).
2. Im Host einen **Wegwerfordner** mit `app.json`, `AGENTS.md` und `TODO.md` mit zwei Tickets öffnen; das zweite nennt unter `### Abhängigkeiten` das erste.
3. „Ticket Management“ öffnen, nur das zweite ankreuzen, „Send to Agent“: Es wird abgelehnt.
4. Beide ankreuzen, Codex wählen, senden: In Codex erscheint ein neuer Thread, der arbeitet. Der Status in `TODO.md` ändert sich erst durch den Agenten.
5. Ein Ticket erneut senden: Warnung, erst „Erneut“ sendet.
6. Mit Claude Code senden: neuer Tab, Prompt steht im Eingabefeld, Enter durch den Nutzer.
7. Mit angemeldetem Copilot: neuer Chat im Agentenmodus, abgesendet.

## Automatisierte Prüfungen
`tests/agents.test.cjs` (pur, Panel-Aktionen) und `tests/host/dispatch.cjs` (Host mit Ersatzbefehl für Codex: Abhängigkeit, fremder Fehler, Doppelklick, Wiederholungssperre, unveränderte Ticketdatei).

## Kontextauswahl (ADR 0012)

`core/context/relevance.ts` wählt ohne KI: genannte Pfade, Objektnamen und IDs, seltene Wörter aus Name und Dateiname. Die Liste ist ausdrücklich unvollständig; der Agent sucht von dort aus weiter. Mit gewählten Modulen bleibt der Modulumfang maßgeblich. Deutsche Tickettexte ohne gemeinsame Begriffe mit englischen Objektnamen ergeben nur die Ordnerübersicht.

`analysis/relatedFiles.ts` fragt den laufenden AL-Sprachserver (Reference Provider) nach Nutzern von höchstens 8 Einstiegsobjekten, längstens 4 s. Ohne aktive AL-Extension oder bei noch startendem Server enthält das Paket weniger oder keine Einträge.

## Verdichtung

`core/context/focus.ts`: Gegenstand ohne Standard-Checklisten, Ticketverdichtung, Begriffsglossar, Widersprüche. `core/context/documents.ts`: unveränderte erzeugte Dokumente mit offenen Platzhaltern werden nicht genannt. Beide gelten für Dispatch und manuelles Paket.
