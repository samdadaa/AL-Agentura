# Events und Subscriber

- **EV-01 [E]** Vorhandene Business-/Integration-Events vor Workarounds nutzen; Signatur im Symbol der Zielversion prüfen.
- **EV-02 [E]** Subscriber klein halten und an eine Codeunit delegieren; kein `Commit`, keine UI ohne `GuiAllowed`, keine Annahme über die Ausführungsreihenfolge mehrerer Subscriber.
- **EV-03 [E]** Am Anfang filtern: `if Rec.IsTemporary() then exit;` bei Tabellen-Events, `RunTrigger` beachten.
- **EV-04 [E]** `IsHandled`: zuerst `if IsHandled then exit;`; nur setzen, wenn die Standardlogik vollständig ersetzt wird – Upgrade-Risiko dokumentieren.
- **EV-05 [E]** Eigene Publisher an fachlich stabilen Stellen (`OnBefore…` mit `IsHandled`, `OnAfter…`), mit allen nötigen Parametern; danach nicht brechend ändern.
- **EV-06 [P]** Publisher sind leere Prozeduren mit `[IntegrationEvent]`/`[BusinessEvent]`; Subscriber-Parameter müssen Namen und Typen des Publishers treffen.
- **EV-07 [E]** Datenbank-Events (`OnAfterInsertEvent` u. a.) sparsam einsetzen; sie wirken auf jede Operation und bremsen Mengenverarbeitung.
- **EV-08 [E]** Nur zeitweise benötigte Subscriber mit `EventSubscriberInstance = Manual` und `BindSubscription`.

Quellen: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-events/>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-events-in-al>
