# Sicherheit, Berechtigungen, Mandanten

- **SC-01 [E]** Berechtigungssätze für eigene Objekte; geringstmögliche Rechte; `InherentPermissions`/`Permissions`-Eigenschaft nur eng und begründet (indirekte Rechte statt direkter).
- **SC-02 [E]** Effektive Berechtigungen mit einem eingeschränkten Benutzer prüfen; fehlende Rechte verständlich behandeln (`ReadPermission`, `WritePermission`).
- **SC-03 [E]** `DataClassification` für jedes Feld; personenbezogene Daten minimieren, nicht in Fehlertexte oder Telemetrie schreiben.
- **SC-04 [E]** Mandanten bleiben getrennt: `DataPerCompany` bewusst setzen; `ChangeCompany` nur begründet und mit Berechtigungsprüfung; Trigger laufen dort im aktuellen Mandanten.
- **SC-05 [E]** Secrets nie in Code, Git oder Logs; `IsolatedStorage` und den Datentyp `SecretText` (ab Runtime 12.0) verwenden.
- **SC-06 [E]** Alle Eingaben von außen (API, Datei, ControlAddIn, Webhook) in AL validieren; die Oberfläche ist keine Sicherheitsgrenze.
- **SC-07 [E]** Ausgehende Aufrufe nur über HTTPS, mit Timeout und Fehlerbehandlung; Ziele aus Setup, nicht aus Benutzereingaben übernehmen.
- **SC-08 [E]** Sandbox und Produktion strikt trennen; keine Veröffentlichung, Datenkorrektur oder Massenbuchung ohne ausdrücklichen Auftrag.

Quelle: <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-entitlements-and-permissionsets-overview>
