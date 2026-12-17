# Changelog

## 2.2.0 – 2026-12-17

Changes since 2.0.1, the last published release.

### Added

- **Agent dispatch:** “Send to Agent” in Ticket Management hands one or more tickets to a new session of Codex, GitHub Copilot or Claude Code. Prerequisites are checked and ordered first. Codex and GitHub Copilot start by themselves; Claude Code is only prefilled, you press Enter. Nothing is handed over in Restricted Mode.
- **Context engineering:** the task intent (for example documentation only, editing the ticket itself, no user interface) selects matching rules and checklists; the task sent to the agent follows the ticket status.
- **Project intelligence:** local analysis of the AL project names the entry points of a ticket. With the AL Language extension active, related files (callers, event subscribers, tests) and Base Application objects are added from the running language service. No additional server is started.
- Context packages state missing symbols and a missing test app and tell the agent to stay inside the project.
- Multi-app projects: shared rules and the harness in the parent project are found without including other apps or projects.
- **Harness engineering:** `--baseline <ticket>` and `--since-baseline <ticket>` judge only what a ticket changed, without commits between tickets. Gates that do not concern the changed files are `not_applicable`.
- **Safe harness update:** “Check Context Drift” updates unchanged harness files after a comparison and only adds missing applicability rules to the gate configuration.
- **Ticket integrity check:** contradictions in ticket files are pointed out, for example “Done” with open acceptance items or evidence under the wrong ticket.
- Ticket Management: delete selected tickets after a confirmation; change the status directly in its column.
- **English user interface:** interface, messages, generated project files, context packages, agent prompts and harness follow the VS Code display language (German for German, English otherwise). A project keeps the language of its documents and tickets; new projects record it in `al-agentura.json`.
- README in English and German.

### Changed

- Context packages are much smaller: documents are named instead of embedded, instructions the agent loads itself are left out, repeated sections appear once, completed items are summarised and untouched placeholder documents are omitted.
- Object and path lists are limited to what the ticket points to, plus a folder map.
- Newly generated `AGENTS.md` files require less mandatory reading and ask for initialisation only on request.
- Newly created tickets get checks that fit the task.
- Ticket Management: header, filters and buttons stay in place while the list scrolls.

### Fixed

- “Complete AL Project” reported a missing `app.json` when the project folder was open and the app lives in a subfolder.
- A ticket that rules out JavaScript, CSS or bridge changes no longer gets ControlAddIn rules and interface checks; “filter” alone no longer counts as user interface.
- Gate results, document states and status and priority lists follow the display language.

### Note

- `al-agentura.json` files written by 2.2.0 may contain `language`; AL Agentura 2.0.1 and older reject such a specification. Use the same version in a team.

## 2.0.1 – 2026-12-17

- Added: ticket management in the panel. “New Ticket” is one form; only title and requirements are mandatory. Number, metadata, test and acceptance checklists are generated and appended to the ticket file.
- Added: ticket list with status, priority, progress, created and last edited; search, filters and date filters with a calendar. Detail view with coloured section titles; status, priority and checkboxes are saved immediately.
- Added: automatic and external numbering, duplicate detection, two-way synchronisation with file changes; real conflicts are shown and never overwritten silently.
- Added: monorepo support: all `TODO*.md` in all subfolders are listed and chosen by folder.
- Added: agents learn the ticket format (hint in new ticket files, section in generated `AGENTS.md`, append to an existing `AGENTS.md` after a preview).
- Added: settings `alAgentura.tickets.file`, `.prefix`, `.numbering`; commands “New Ticket” and “Ticket Management”.
- Changed: context package and drift check read the chosen ticket file instead of always `TODO.md`.
- Fixed: side bar, views and editor title button could be missing although 2.0.0 was shown as installed (a leftover local test build with the same number was reused). Settings and workspace data are kept.
- Changed: the package check also compares contributions and activation events of the VSIX with the manifest.

## 2.0.0 – 2026-12-15

- Added: own side bar “AL Agentura” (Activity Bar) with status, next step and one card per task, and one workspace panel for all flows. “Complete AL Project” and “Improve Project” are steppers (project type, modules, object types, capabilities, intake, test app, preview, run, result); preview tree, results, quality gate results, context package and drift appear inside the panel.
- Changed: no more chains of quick picks, preview tabs, static report tabs or modal pickers; quality gates are confirmed inside the panel (project commands listed) and nothing runs before the run action. See ADR 0009.
- Fixed: previews no longer create untitled or dirty documents; a tree view shows the exact plan.
- Added: custom architectures (`al-agentura.json`), module layouts, capabilities, multi-app and test app.
- Added: ControlAddIn standard 1.0 with starter, bridge contract and gates.
- Added: per-ticket context packages, drift check, agent adapters.
- Added: dependency-free quality gate runner with evidence, CI example and a confirmed in-editor run (trusted workspaces only).
- Added: project index, additive “Improve Project”, central Start command.
- Added: versioned offline AL guideline library (code style, naming, architecture, performance, events, errors, testing, security, upgrade, translations, analyzers, integration) in every project and context package.
- Added: “Complete AL Project” adds structure, rules and checks to an AL project you created yourself (e.g. with `AL: Go!`). The extension starts no Microsoft command.
- Fixed: files that AL tools write while a preview is open (symbols, snapshots, launch.json) no longer make the preview outdated.
- Added: “Check Readiness”; AL compiler, analyzers and .NET are detected automatically.
- Added: confirmed updates of unchanged generated documentation, status bar hint, reasoned findings in “Improve Project”, wizard draft resume.
- Added: complete ControlAddIn starter (host page, AL handler, permission set) and UI/CSS tests.
- Changed: Standard and Modular now use the same architecture engine and create only the folders they need.
- Removed: the commands “Create Standalone Scaffold”, “Setup Open AL Project”, “Analyze Open AL Project”, “Open Project” and “Preview Architecture”. “Complete AL Project” replaces them; Start, Readiness, Improve, Context Package, Context Drift, Quality Gates remain.
- Added: “Complete AL Project” asks for the publisher and the object ID range of the test app (proposed, editable, validated) and offers to open the workspace when the structure lives above the opened folder.
- Added: quality gate “no nested apps”; a required gate that was not executed stays required and is reported as not executed instead of “optional”.
- Fixed: starter AL files carry a namespace (AA0247); the ControlAddIn keeps the search box in line with the applied filter when a navigation is declined, protects dialogs while saving and reports bridge failures; `.altestrunner/` is ignored by git.
- Changed: AL guideline set 1.1 – platform rules are limited to what the compiler or Business Central enforces; file references are exact. Generated AGENTS.md: a commissioned ticket covers tests, fixes and documentation; no interim approvals.
- Removed: FinOps (cost evaluation, `finops/` project files and the agent rule to record usage). Reading token usage from agent sessions proved too unreliable across agents; the size and token estimate of the context package stays.
- Changed: the README screenshots were replaced by new recordings of this version.
- Added: “Create Context Package” accepts several tickets (select-all supported) and produces one package or one short prompt for the chosen set; “Check Context Drift” follows the chosen set.
- Fixed: names in a permission list (`page "X" = X`) are no longer reported as duplicate objects; a missing root `app.json` is no longer reported when the apps live in subfolders.

## 1.0.4 – 2026-11-02

- Removed automatic Microsoft AL: Go! integration, background waiting, persisted order journal and experimental integration command.
- Clarified commands for setting up an already opened AL project and for independently creating a scaffold.
- Preserved safe project inspection, conflict-aware preview, AL project structure and agent-ready Markdown templates.
- Updated README, Marketplace metadata and tests to match the supported manual workflow.
- Added `npm run clean:release` for generated artifacts and outdated VSIX packages.

## Previous releases

Earlier releases experimented with Microsoft AL project handoff. That experimental workflow is no longer supported.
