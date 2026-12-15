# Performance und Datenbankzugriff

## Lesen
- **PF-01 [E]** `Get` für den Primärschlüssel; `FindFirst`/`FindLast` für genau einen Satz; `FindSet` nur zum Iterieren; `IsEmpty` statt `Count` oder `Find` für Existenzprüfungen.
- **PF-02 [E]** `SetRange` für feste Werte, `SetFilter` mit Platzhaltern (`%1`) statt Stringverkettung. Filter vor dem Zugriff setzen; `Reset`, wenn alte Filter möglich sind.
- **PF-03 [E]** `SetCurrentKey` passend zu Filtern und Sortierung; fehlende Schlüssel bewusst anlegen (auch `SumIndexFields`), nicht auf Vorrat.
- **PF-04 [E]** Partielle Records mit `SetLoadFields` (ab Runtime 6.0) auf reinen Lesepfaden, vor `Get`/`Find`. Nicht geladene Felder werden nachgeladen; bei Sätzen, die geändert, umbenannt oder kopiert werden, lohnt es sich meist nicht.
- **PF-05 [E]** FlowFields mit `CalcFields` nur bei Bedarf; in Schleifen `SetAutoCalcFields` oder mengenorientiert (`CalcSums`, Queries).

## Schleifen und Mengen
- **PF-06 [E]** Keine `Get`/`Find`/`CalcFields`/`Modify` je Schleifendurchlauf, wenn `ModifyAll`, `DeleteAll`, `CalcSums`, Query oder ein zwischengespeichertes `Dictionary` genügt.
- **PF-07 [P]** `ModifyAll`/`DeleteAll` führen Trigger nur mit `true` aus; Event-Subscriber oder Trigger auf der Tabelle können die Mengenoperation in Einzeloperationen auflösen.
- **PF-08 [E]** Temporäre Records nur, wenn sie Zugriffe tatsächlich sparen; Speicherbedarf bedenken.
- **PF-09 [E]** `TextBuilder` statt wiederholter Textverkettung; `List`/`Dictionary` statt Hilfstabellen.

## Sperren und lange Läufe
- **PF-10 [E]** Lese-Isolation gezielt setzen (`ReadIsolation`, ab Runtime 11.0); `LockTable` nur, wenn gelesene Werte bis zum Schreiben stabil sein müssen.
- **PF-11 [E]** Tabellen immer in gleicher Reihenfolge sperren; Transaktionen kurz halten; keine Benutzerdialoge innerhalb einer Schreibtransaktion.
- **PF-12 [E]** Massendaten in Blöcken und wiederaufsetzbar verarbeiten (Job Queue, Status je Satz).
- **PF-13 [E]** Optimierungen mit realistischen Datenmengen messen (Performance Profiler, SQL-Statistiken); keine unbelegten Gewinne behaupten.

Quellen: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-performance/>, <https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-partial-records>
