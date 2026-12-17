# AL conventions — {{PROJECT_NAME}}

> The detailed, binding rules are in the [AL development standard](engineering/AL_STANDARD.md). This file holds the decisions of this project.

> Check existing AL files and `app.json` first. The following values are **default recommendations** from AL Guidelines, not a request to restructure afterwards. Document project conventions and change them only after approval.

## 1. Names and files

- Project prefix/suffix: **To be checked**. Check the existing namespace / object style in the code.
- AL object names must meet the platform length restrictions (usually at most 30 characters including prefix/suffix); choose unique, understandable terms.
- Preferred file: `<ObjectName>.<ObjectType>.al` (e.g. `SalesOrderProcessor.Codeunit.al`, `CustomerSetup.Table.al`) if compatible with the project rule.
- PascalCase for named elements where AL syntax and the existing code allow it; keep readable business terms for AL object names with spaces.
- Function names by activity (`Calculate...`, `Validate...`, `Create...`); avoid ambiguity.
- Optional XML documentation for procedures that need explanation / are public; no wrong comments.
- Mind labels, tooltips and translatability; no hard-coded UI error messages where labels fit.

## 2. Folder profiles

| Profile | Layout | Decision |
| --- | --- | --- |
| Standard | `src/Tables`, `src/Pages`, `src/Codeunits` etc. | AL Agentura MVP; keep if chosen |
| Modular | `src/<Module>/Tables`, `src/<Module>/Codeunits` etc. | Modularisation by confirmed modules |
| Feature-first | `src/<BusinessArea>/<Feature>` with AL object types as needed | Alternative oriented on AL Guidelines, **not implemented automatically by AL Agentura** |

Do not invent a new structure with every ticket. Move no existing file without the user's approval.

## 3. Formatting

- AL Guidelines baseline: consistently **2 spaces**, but an existing team rule and AL formatter configuration take precedence.
- Uniform `begin`/`end`, readable `if`/`case` blocks; short clearly named procedures instead of huge UI triggers.
- Aim for one clear responsibility per AL object/procedure; no unused variables/unclear abbreviations.

## 4. Object IDs and app configuration

- Take ID ranges only from a valid `app.json` and, if applicable, agreed reservation rules. Checking collisions against real objects is mandatory.
- Check `runtime`, `application`, `platform`, dependencies and feature availability **for the specific target version**.
- Create no foreign objects with identical ID, name or unsuitable namespace.
- No freely invented `app.json` when there are no reliable target version/publisher details.

## 5. Performance

- Filters before `FindSet`/`Get`, as selective as possible and respecting keys.
- Consider `SetLoadFields` for compatible pure read access and account for required fields; check write paths carefully in particular.
- Avoid SQL/DB access in loops, unnecessary `Modify`/`CalcFields`, locks and long transactions; verify optimisations with real data.
- Use temporary records when they really reduce cost, not as a universal solution.

## 6. Events, errors, extensibility

- Prefer events/subscribers when supported extension points are available. Check publisher/subscriber contracts and skip flags before use.
- Clear, localisable error messages; do not assume `TryFunction` behaviour, write access and rollback wholesale.
- No catch-all suppression, no personal data in telemetry events.

## 7. Tests and version safety

- AL-Go app/test separation only in a matching workspace, the test project references the app.
- New test objects only on explicit request; still secure every code change with realistic test cases and existing tests if any.
- Analyzers and compiler according to project/BC version; mark checks that were not executed as open.

**Sources:**
- https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-code-style/
- https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-naming-conventions/
- https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-performance/
- https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-error-handling/
- https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-events/
