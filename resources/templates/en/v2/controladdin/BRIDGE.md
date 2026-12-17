# AL-JS bridge: {{ADDIN_NAME}} (contract version 1)

| Direction | Name | Parameters | Purpose |
|---|---|---|---|
| JS → AL | `ControlReady` | – | Ready handshake; AL sends data only afterwards |
| JS → AL | `RequestData` | `RequestId: Integer`, `ContextJson: Text` | Request data for the current filter context |
| JS → AL | `OpenRecord` | `RecordId: Text`, `ContextJson: Text` | Drilldown in the same filter context |
| AL → JS | `SetData` | `RequestId: Integer`, `PayloadJson: Text` | Response: `{"version":1,"page":1,"pageSize":50,"total":0,"columns":[],"rows":[{"id":"","cells":[]}]}` |
| AL → JS | `SetError` | `RequestId: Integer`, `Message: Text` | Understandable error message for the request |

AL checks permissions and validates every incoming value. `ContextJson`: `{"version":1,"page":1,"filters":{"search":""}}`. JS discards responses with a stale `RequestId`; without a response JS reports an error with retry after 30 seconds. AL side: host page, handler codeunit (validation, error response) and permission set; the business query belongs in `TryBuildResponse`. Editable views register with `ALAApp.setDirtyCheck`. Resources: [Standard](CONTROLADDIN_STANDARD.md).
