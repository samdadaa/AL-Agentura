# APIs und Integrationen

- **IN-01 [P]** API-Seiten benötigen `PageType = API`, `APIPublisher`, `APIGroup`, `APIVersion`, `EntityName` und `EntitySetName`. *Empfehlung dazu:* `ODataKeyFields = SystemId` als stabiler Schlüssel.
- **IN-02 [E]** Veröffentlichte API-Verträge versionieren; nur benötigte Felder; keine internen Schlüssel als Vertrag.
- **IN-03 [E]** Eingaben validieren; Fehler verständlich zurückgeben; wiederholte Aufrufe dürfen nichts doppelt anlegen (idempotent).
- **IN-04 [E]** `HttpClient`: Timeout setzen, Statuscode prüfen, Wiederholung nur bei sicheren Operationen; in Sandboxes muss das Zulassen ausgehender Aufrufe je App eingerichtet sein.
- **IN-05 [E]** Authentifizierung über OAuth 2.0 (System Application); Zugangsdaten nach SC-05 speichern.
- **IN-06 [E]** Asynchrone Verarbeitung über Job Queue oder Task Scheduler mit Fehlerprotokoll.

Quelle: <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-api-pagetype>
