# Harness

Requirement: Node.js 20 or newer. Configuration: `harness.config.json` (contract version 1).

```text
node harness/run.mjs --list              show gates
node harness/run.mjs --evidence          all gates, evidence to harness/evidence/latest.json
node harness/run.mjs --gate bridge       repeat one deliberately (overall status stays incomplete)
node harness/run.mjs --automated         without manual gates (CI)
node harness/run.mjs --status            is the last evidence still current?
```

Exit codes: 0 all required gates passed · 1 failed · 2 blocked/incomplete · 3 cancelled · 4 configuration error.

Commands run without a shell; only programs from `allowedExecutables` are allowed. `${env:NAME}` in arguments is read from the environment. There are no automatic fixes, installations or deployments.

## Baseline per ticket
`node harness/run.mjs --baseline AL-012` records checksums of all project files in `harness/evidence/baseline-AL-012.json` right before the work; `--since-baseline AL-012` judges only files that are new, changed or deleted since then. Nothing is committed and nothing is reset.

- An existing baseline is kept, so that a second call during the work cannot hide anything; replace it only with `--fresh`. Baselines older than 14 days and more than 20 are removed.
- Without the baseline every gate applies.
- Attribution is per file: what was already changed before and is changed again is listed under `overlapping`. Changes by others during the work count too.
- The checks always judge the whole project. `lastKnown` names a gate that did not pass before and was not judged by this run.

## Applicability (`--since-baseline <ticket>`, `--since <commit>`)
Gates with `appliesTo` (path patterns, optionally patterns in AL content, old or new version) are `not_applicable` when no matching file has changed since the commit; uncommitted and new files count. Without `--since`, without Git, without changes or after a change of the gate configuration every gate applies. `not_applicable` is no `pass`; `skipped` means neither passed nor not applicable. To require a gate always, remove `appliesTo`.

## What a "pass" proves
| Type | Proves | Does not prove |
|---|---|---|
| Text check | files, JSON, IDs, names, references | that AL compiles |
| Symbols | packages are in `.alpackages` | the right version |
| Compiler | `alc` built the app | analyzers, behaviour |
| Analyzers | cops ran; the number of warnings is in the result | business correctness |
| Tests | run in the named sandbox | production behaviour |

`--static` runs without AL tools, `--build` with compiler and analyzers, each without sandbox tests.

## AL build
Compiler, analyzers and .NET are determined automatically from the installed AL Language extension and the usual .NET locations. Other locations: `AL_EXTENSION_PATH`, `ALC_DLL`, `DOTNET_PATH`. Download symbols per app with "AL: Download symbols". `node harness/run.mjs --doctor` shows what is found. The app is built before the test app; output to `.output/`.

## Manual evidence (`harness/evidence/manual.json`)
Take the fingerprint from the last output or `harness/evidence/latest.json` (the file `manual.json` is created with the first entry); after content changes the evidence becomes invalid.

```json
{ "ui-theme": { "status": "pass", "date": "2027-01-15", "note": "Light and dark in the BC client", "fingerprint": "<full fingerprint>" } }
```
