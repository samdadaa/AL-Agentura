# Objekt- und Modulentwurf

- **AR-01 [E]** Nach Fachbereich/Feature gliedern, wenn neu geplant; bestehende Struktur nicht allein deshalb verschieben.
- **AR-02 [E]** Geschäftsregeln in Codeunits; Pages zeigen und delegieren; Tabellen sichern Konsistenz (`OnValidate`, `TableRelation`).
- **AR-03 [E]** Standard erweitern statt kopieren: Table-/Page-/Enum-Extension, Events, Interfaces.
- **AR-04 [E]** Vor eigener Lösung prüfen, ob Base App oder System Application das bereits bietet (Nummernserien, E-Mail, Azure-Funktionen, Retention, Upgrade Tags, No.-Series, Dimensionen).
- **AR-05 [E]** Varianten über Enum + Interface statt `case` an vielen Stellen; so bleibt die Erweiterung erweiterbar.
- **AR-06 [E]** Öffentliche Oberfläche klein halten: `Access = Internal` und `local`, wenn kein externer Aufrufer beabsichtigt ist; Veröffentlichtes ist ein Vertrag.
- **AR-07 [E]** Modulabhängigkeiten gerichtet und dokumentiert halten; keine Zyklen; gemeinsame Bausteine in ein Shared-Modul nur bei echtem Mehrfachgebrauch.
- **AR-08 [E]** Setup-Daten in Setup-Tabellen mit sinnvollem Fehlertext, wenn nicht eingerichtet; keine hartkodierten Konten, Nummern oder Mandantennamen.
- **AR-09 [E]** Datenfluss, Seiteneffekte und Transaktionsgrenzen je Ablauf in `docs/ARCHITECTURE.md` festhalten.
