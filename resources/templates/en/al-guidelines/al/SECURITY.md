# Security, permissions, tenants

- **SC-01 [E]** Permission sets for own objects; least privilege; `InherentPermissions`/`Permissions` property only narrowly and with a reason (indirect instead of direct rights).
- **SC-02 [E]** Check effective permissions with a restricted user; handle missing rights understandably (`ReadPermission`, `WritePermission`).
- **SC-03 [E]** `DataClassification` for every field; minimise personal data, do not write it into error texts or telemetry.
- **SC-04 [E]** Companies stay separate: set `DataPerCompany` deliberately; `ChangeCompany` only with a reason and a permission check; triggers run there in the current company.
- **SC-05 [E]** Never put secrets into code, Git or logs; use `IsolatedStorage` and the `SecretText` data type (from runtime 12.0).
- **SC-06 [E]** Validate all input from outside (API, file, ControlAddIn, webhook) in AL; the user interface is not a security boundary.
- **SC-07 [E]** Outgoing calls only via HTTPS, with timeout and error handling; take targets from setup, not from user input.
- **SC-08 [E]** Separate sandbox and production strictly; no publishing, data correction or mass posting without an explicit request.

Source: <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-entitlements-and-permissionsets-overview>
