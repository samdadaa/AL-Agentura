# Analyzers, PTE and AppSource

- **AN-01 [E]** CodeCop and UICop active for every project; fix warnings or downgrade them with a reason in the ruleset file, do not suppress wholesale.
- **AN-02 [P]** PerTenantExtensionCop for customer extensions (PTE), AppSourceCop for AppSource – never both at once.
- **AN-03 [P]** PTE: object IDs 50000–99999. AppSource: range assigned by Microsoft, registered prefix/suffix, `AppSourceCop.json` (in the app folder next to `app.json`), required fields in `app.json` (among others `brief`, `description`, `privacyStatement`, `EULA`, `help`, `logo`).
- **AN-04 [E]** AppSource requires upgrade compatibility with the published version; configure the baseline for AppSourceCop.
- **AN-05 [K]** Analyzer results count only if the run really happened (harness gate `al-analyzers-…` or AL output in VS Code).

Source: <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-using-code-analysis-tool>
