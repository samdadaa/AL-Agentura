# Style and naming

## Style
- **CS-01 [E]** Consistent indentation (AL formatter; AL Guidelines: 2 spaces or the existing team rule). Do not reformat on the side.
- **CS-02 [E]** `begin`/`end` only for several statements; `then begin` on one line; `else` matching the `end`.
- **CS-03 [E]** Short procedures with one task; early `exit` instead of deep nesting; `case` instead of long `if` chains.
- **CS-04 [E]** Keywords lower case, method calls with parentheses, `this`/`Rec.` explicit. *Platform:* with the `NoImplicitWith` feature in `app.json` implicit `Rec` is no longer allowed, `with` has been removed in newer runtimes.
- **CS-05 [E]** Declare variables ordered by type (CodeCop AA0021); no unused variables.
- **CS-06 [E]** XML comments for public procedures; comments explain the why.

## Naming
- **NM-01 [P]** Object names at most 30 characters including prefix/suffix; unique per object type.
- **NM-02 [K]** Prefix/suffix (at least three characters) or namespace (from runtime 11.0) according to `docs/CONVENTIONS.md`; registered and mandatory for AppSource.
- **NM-03 [E]** One file per object: `<Name>.<ObjectType>.al`, e.g. `SalesPostingHelper.Codeunit.al`, `CustomerCard.PageExt.al`.
- **NM-04 [E]** PascalCase; record variables are named like the table; temporary records with the prefix `Temp`.
- **NM-05 [E]** Procedures named as activities (`CalculateDiscount`); no abbreviations without business meaning.
- **NM-06 [E]** Label variables with a suffix by purpose (`Err`, `Msg`, `Qst`, `Lbl`, `Txt`, `Tok`; CodeCop AA0074).

Sources: <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-code-style/>, <https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-naming-conventions/>
