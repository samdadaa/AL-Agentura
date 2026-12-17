# APIs and integrations

- **IN-01 [P]** API pages need `PageType = API`, `APIPublisher`, `APIGroup`, `APIVersion`, `EntityName` and `EntitySetName`. *Recommendation:* `ODataKeyFields = SystemId` as a stable key.
- **IN-02 [E]** Version published API contracts; only required fields; no internal keys as a contract.
- **IN-03 [E]** Validate inputs; return errors understandably; repeated calls must not create anything twice (idempotent).
- **IN-04 [E]** `HttpClient`: set a timeout, check the status code, retry only safe operations; in sandboxes outgoing calls must be allowed per app.
- **IN-05 [E]** Authentication via OAuth 2.0 (System Application); store credentials according to SC-05.
- **IN-06 [E]** Asynchronous processing via job queue or task scheduler with an error log.

Source: <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-api-pagetype>
