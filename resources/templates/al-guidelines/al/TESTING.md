# Tests

- **TS-01 [P]** Test-Codeunits tragen `Subtype = Test` und `[Test]`-Prozeduren. *Empfehlung dazu:* Tests liegen in einer eigenen Test-App, die von der App abhängt – nie umgekehrt.
- **TS-02 [E]** Aufbau GIVEN / WHEN / THEN; ein Verhalten je Test; sprechende Namen.
- **TS-03 [E]** Zusicherungen über `Library Assert` (Abhängigkeit in der Test-App); `asserterror` plus Prüfung des erwarteten Fehlers.
- **TS-04 [E]** Testdaten selbst anlegen, isoliert und wiederholbar; keine Annahmen über Cronus-Daten oder echte Kundendaten.
- **TS-05 [P]** UI-Interaktionen über `TestPage` und Handler (`MessageHandler`, `ConfirmHandler`, `ModalPageHandler`) abfangen.
- **TS-06 [E]** `TestPermissions` und Berechtigungssätze gezielt prüfen, nicht nur mit SUPER testen.
- **TS-07 [E]** Mindestfälle: Erfolg, ungültige/leere Eingabe, fehlende Berechtigung, Wiederholung (keine Doppelverarbeitung), Teilfehler, Rundung/Datumsgrenzen; bei Buchungen Storno und Dimensionen.
- **TS-08 [K]** Ein Smoke-Test belegt nur, dass der Testlauf funktioniert – er ist kein fachlicher Nachweis.
- **TS-09 [E]** Ausführung nur in Sandbox/Container; Ergebnis mit Version und Datum dokumentieren.

Quellen: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-testing/>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-testing-application>
