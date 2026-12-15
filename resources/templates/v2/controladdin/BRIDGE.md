# AL-JS-Bridge: {{ADDIN_NAME}} (Vertragsversion 1)

| Richtung | Name | Parameter | Zweck |
|---|---|---|---|
| JS → AL | `ControlReady` | – | Ready-Handshake; AL sendet erst danach Daten |
| JS → AL | `RequestData` | `RequestId: Integer`, `ContextJson: Text` | Daten zum aktuellen Filterkontext anfordern |
| JS → AL | `OpenRecord` | `RecordId: Text`, `ContextJson: Text` | Drilldown im selben Filterkontext |
| AL → JS | `SetData` | `RequestId: Integer`, `PayloadJson: Text` | Antwort: `{"version":1,"page":1,"pageSize":50,"total":0,"columns":[],"rows":[{"id":"","cells":[]}]}` |
| AL → JS | `SetError` | `RequestId: Integer`, `Message: Text` | Verständliche Fehlermeldung zur Anfrage |

AL prüft Berechtigungen und validiert jeden eingehenden Wert. `ContextJson`: `{"version":1,"page":1,"filters":{"search":""}}`. Antworten mit veralteter `RequestId` verwirft JS; ohne Antwort meldet JS nach 30 Sekunden einen Fehler mit Wiederholen. AL-Seite: Host-Page, Handler-Codeunit (Prüfung, Fehlerantwort) und Berechtigungssatz; die fachliche Abfrage gehört in `TryBuildResponse`. Bearbeitbare Ansichten melden sich mit `ALAApp.setDirtyCheck` an. Ressourcen: [Standard](CONTROLADDIN_STANDARD.md).
