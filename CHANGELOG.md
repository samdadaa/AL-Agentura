# Changelog

## Unreleased

- Ticket management: tick tickets and delete them after a confirmation; change the status directly in its column.
- English interface: user interface, messages, generated project files, context packages, agent prompts and the harness follow the VS Code display language (German for German, English otherwise). Existing ticket files keep their language; German and English projects are recognised in both.
- README in English, German version in README.de.md.
- Ticketverwaltung: Kopf, Filter und Knöpfe bleiben stehen, nur die Liste scrollt. Nach dem Anlegen oder Speichern springt das Formular nach oben; die Erfolgsmeldung ist eine grüne Box.
- Mehrere Apps: Kontextpaket findet gemeinsame Regeln und das Harness im übergeordneten Projekt, ohne fremde Apps oder Projekte einzubeziehen.
- Auftragstext richtet sich nach dem Ticketstatus; frühere Prüfnachweise erweitern den Umfang nicht; genannte Abhängigkeiten werden berücksichtigt.
- Kontextpaket: bestätigt betroffene Base-App-Objekte und verbindende Events über den laufenden AL-Sprachdienst; Unbestätigtes bleibt gekennzeichnet.
- Much smaller context packages: the manual package names documents instead of embedding them; standard test and approval checklists no longer select rule topics; ticked items are summarised; untouched placeholder documents are left out; gates appear once.
- German business terms name the likely Base Application objects; a blocked ticket and ticked items without matching code are pointed out.
- Newly generated AGENTS.md: initialisation only when asked for; a context package replaces the general mandatory reading.
- Context package: lists only the files and objects the ticket text points to (once each), a folder map and, for UI tickets, the ControlAddIn scripts, instead of up to 100 arbitrary objects and paths.
- Copilot is pointed to the AL language tools when the AL extension provides them.
- With the AL extension active, the package also names files that use the entry objects (callers, event subscribers, tests).
- The prompt names the ticket's line so the ticket file need not be read as a whole; newly generated AGENTS.md files require less mandatory reading.

## 2.2.0 – unreleased

- Added: “Send to Agent” in Ticket Management. Select one or more tickets; prerequisites are checked and ordered, the existing context package is built and handed to a new session of the installed agent. Codex and GitHub Copilot start by themselves; Claude Code is only prefilled, you press Enter.
- Added: the context package for agents names documents instead of embedding them and leaves out instructions the agent loads itself; identical sections of several tickets appear once (also in the manual package). The notice shows the prompt size with an estimated token count.
- Fixed: “Complete AL Project” reported a missing app.json when the project folder was open and the app lives in a subfolder.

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
