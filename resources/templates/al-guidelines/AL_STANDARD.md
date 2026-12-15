# AL-Entwicklungsstandard (AL Agentura, Regelstand 1.1)

Verbindlich vor jeder Arbeit an AL-Code. Offline vollständig; die Links dienen der Nachprüfung.

## Ebenen
- **[P] Plattform:** vom Compiler oder von Business Central selbst erzwungen oder festgelegt (Sprache, Laufzeitverhalten, `app.json`-Schema). Analyzer-Regeln und Marktplatz-Vorgaben sind [E], sofern der Compiler sie nicht verweigert.
- **[E] Empfehlung:** Community-/Microsoft-Praxis (u. a. AL Guidelines); Abweichung begründen.
- **[K] Konvention:** Festlegung dieses Projekts; steht in `docs/CONVENTIONS.md` (im Projektstamm) und hat Vorrang vor [E].

Versionshinweise („ab Runtime x“) gegen `runtime` in `app.json` prüfen. Nicht verfügbare Sprachmittel nicht verwenden.

## Kernregeln (immer)
- **K-01 [E]** Erst Bestand lesen: `app.json`, betroffene Objekte, Events, Tests, vorhandene Muster. Bestehende Konvention schlägt Empfehlung.
- **K-02 [P]** Standardobjekte lassen sich nicht ändern; Erweiterungen laufen über Table-/Page-Extensions, Events und veröffentlichte Erweiterungspunkte. *Empfehlung dazu:* BC-Standardprozesse (Buchen, Nummernserien, Dimensionen, Freigaben) wiederverwenden statt nachbauen.
- **K-03 [P]** Objekt- und Feld-IDs nur aus `idRanges`; Objektnamen höchstens 30 Zeichen inklusive Prefix/Suffix.
- **K-04 [E]** Filter vor jedem Datenzugriff; keine Datenbankzugriffe in Schleifen, wenn eine mengenorientierte Lösung möglich ist.
- **K-05 [E]** Fachlogik in Codeunits, nicht in Page-Triggern; Feldänderungen mit `Validate`, wenn Trigger-Logik gelten soll.
- **K-06 [E]** Kein `Commit` ohne begründete Transaktionsgrenze; Fehler nie still schlucken.
- **K-07 [E]** Neue Tabellen erhalten Berechtigungssätze und `DataClassification` (Analyzer und AppSource prüfen das, der Compiler erzwingt es nicht); Berechtigungen nie umgehen.
- **K-08 [E]** Sichtbare Texte als übersetzbare `Label`/`Caption`/`ToolTip`; keine Secrets im Code.
- **K-09 [K]** Compiler, Analyzer und Tests nur als bestanden melden, wenn sie ausgeführt wurden.
- **K-10 [E]** Nur die im Ticket verlangte Änderung; keine Massen-Refactorings, keine erfundene Fachlogik.

## Themen (vor Arbeit am jeweiligen Thema lesen)
| Thema | Datei |
|---|---|
| Stil und Benennung | [CODE_STYLE.md](al/CODE_STYLE.md) |
| Objekt- und Modulentwurf, BC-Standard | [ARCHITECTURE.md](al/ARCHITECTURE.md) |
| Performance und Datenbankzugriff | [PERFORMANCE.md](al/PERFORMANCE.md) |
| Events und Subscriber | [EVENTS.md](al/EVENTS.md) |
| Fehler, Transaktionen, Commit | [ERROR_HANDLING.md](al/ERROR_HANDLING.md) |
| Tests | [TESTING.md](al/TESTING.md) |
| Sicherheit, Berechtigungen, Mandanten | [SECURITY.md](al/SECURITY.md) |
| Buchung, Datenintegrität, Upgrade | [DATA_UPGRADE.md](al/DATA_UPGRADE.md) |
| Übersetzungen, Captions, Tooltips | [UI_TEXT.md](al/UI_TEXT.md) |
| Analyzer, PTE und AppSource | [ANALYZERS.md](al/ANALYZERS.md) |
| APIs und Integrationen | [INTEGRATION.md](al/INTEGRATION.md) |

## Quellen und Herkunft
Eigenständig formulierte Regeln, keine Kopie externer Texte. Orientierung: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-choosing-runtime>. Stand der Zusammenstellung: 2026-12. Versionsabhängige Details vor Verwendung in der Dokumentation der Zielversion prüfen.
