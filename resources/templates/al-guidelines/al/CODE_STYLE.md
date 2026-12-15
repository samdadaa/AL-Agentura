# Stil und Benennung

## Stil
- **CS-01 [E]** Konsistente Einrückung (AL-Formatter; AL Guidelines: 2 Leerzeichen bzw. vorhandene Teamregel). Nicht nebenbei umformatieren.
- **CS-02 [E]** `begin`/`end` nur für mehrere Anweisungen; `then begin` in einer Zeile; `else` passend zum `end`.
- **CS-03 [E]** Kurze Prozeduren mit einer Aufgabe; frühes `exit` statt tiefer Verschachtelung; `case` statt langer `if`-Ketten.
- **CS-04 [E]** Schlüsselwörter klein, Methodenaufrufe mit Klammern, `this`/`Rec.` explizit. *Plattform dazu:* Mit dem Feature `NoImplicitWith` in `app.json` ist implizites `Rec` nicht mehr erlaubt, `with` ist in neueren Runtimes entfernt.
- **CS-05 [E]** Variablen nach Typ geordnet deklarieren (CodeCop AA0021); keine ungenutzten Variablen.
- **CS-06 [E]** XML-Kommentare für öffentliche Prozeduren; Kommentare erklären das Warum.

## Benennung
- **NM-01 [P]** Objektnamen höchstens 30 Zeichen inklusive Prefix/Suffix; eindeutig je Objekttyp.
- **NM-02 [K]** Prefix/Suffix (mindestens drei Zeichen) oder Namespace (ab Runtime 11.0) laut `docs/CONVENTIONS.md`; für AppSource verpflichtend registriert.
- **NM-03 [E]** Eine Datei je Objekt: `<Name>.<Objekttyp>.al`, z. B. `SalesPostingHelper.Codeunit.al`, `CustomerCard.PageExt.al`.
- **NM-04 [E]** PascalCase; Record-Variablen heißen wie die Tabelle; temporäre Records mit Präfix `Temp`.
- **NM-05 [E]** Prozeduren als Tätigkeit (`CalculateDiscount`); keine Abkürzungen ohne Fachbezug.
- **NM-06 [E]** Label-Variablen mit Suffix nach Zweck (`Err`, `Msg`, `Qst`, `Lbl`, `Txt`, `Tok`; CodeCop AA0074).

Quellen: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-code-style/>, <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-naming-conventions/>
