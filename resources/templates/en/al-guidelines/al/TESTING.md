# Tests

- **TS-01 [P]** Test codeunits carry `Subtype = Test` and `[Test]` procedures. *Recommendation:* tests live in their own test app that depends on the app – never the other way round.
- **TS-02 [E]** GIVEN / WHEN / THEN structure; one behaviour per test; descriptive names.
- **TS-03 [E]** Assertions via `Library Assert` (dependency in the test app); `asserterror` plus a check of the expected error.
- **TS-04 [E]** Create test data yourself, isolated and repeatable; no assumptions about Cronus data or real customer data.
- **TS-05 [P]** Catch UI interactions via `TestPage` and handlers (`MessageHandler`, `ConfirmHandler`, `ModalPageHandler`).
- **TS-06 [E]** Check `TestPermissions` and permission sets deliberately, do not test only with SUPER.
- **TS-07 [E]** Minimum cases: success, invalid/empty input, missing permission, repetition (no double processing), partial failure, rounding/date limits; for postings reversal and dimensions.
- **TS-08 [K]** A smoke test only proves that the test run works – it is no business evidence.
- **TS-09 [E]** Run only in a sandbox/container; document the result with version and date.

Sources: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-testing/>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-testing-application>
