# Events and subscribers

- **EV-01 [E]** Use existing business/integration events before workarounds; check the signature in the symbols of the target version.
- **EV-02 [E]** Keep subscribers small and delegate to a codeunit; no `Commit`, no UI without `GuiAllowed`, no assumption about the execution order of several subscribers.
- **EV-03 [E]** Filter at the start: `if Rec.IsTemporary() then exit;` for table events, mind `RunTrigger`.
- **EV-04 [E]** `IsHandled`: first `if IsHandled then exit;`; set it only when the standard logic is replaced completely – document the upgrade risk.
- **EV-05 [E]** Own publishers at places that are stable in business terms (`OnBefore…` with `IsHandled`, `OnAfter…`), with all required parameters; do not change them in a breaking way afterwards.
- **EV-06 [P]** Publishers are empty procedures with `[IntegrationEvent]`/`[BusinessEvent]`; subscriber parameters must match names and types of the publisher.
- **EV-07 [E]** Use database events (`OnAfterInsertEvent` etc.) sparingly; they affect every operation and slow down bulk processing.
- **EV-08 [E]** Subscribers needed only temporarily with `EventSubscriberInstance = Manual` and `BindSubscription`.

Sources: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-events/>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-events-in-al>
