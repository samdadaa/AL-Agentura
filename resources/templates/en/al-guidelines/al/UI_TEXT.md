# Translations, captions, tooltips

- **UI-01 [P]** `"features": ["TranslationFile"]` in `app.json`; XLIFF under `Translations`, do not maintain the generated `.g.xlf` by hand.
- **UI-02 [E]** `Caption` for objects, fields and actions; `Label` with `Comment` for placeholders; `Locked = true` for values not to be translated.
- **UI-03 [E]** `ToolTip` and `ApplicationArea` for fields and actions (UICop/AppSourceCop require them; without `ApplicationArea` the element stays invisible in the web client); tooltips explain the effect, not the field name.
- **UI-04 [E]** Use standard page types and action areas; highlight important actions (`Promoted`), confirm destructive ones (`ConfirmManagement`).
- **UI-05 [E]** Set `UsageCategory` so that pages and reports can be found via search.

Source: <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-work-with-translation-files>
