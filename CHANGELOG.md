# Changelog

## 2.0.0 – unveröffentlicht

- Fixed: previews no longer create untitled or dirty documents; a tree view shows the exact plan.
- Added: custom architectures (`al-agentura.json`), module layouts, capabilities, multi-app and test app.
- Added: ControlAddIn standard 1.0 with starter, bridge contract and gates.
- Added: per-ticket context packages, drift check, agent adapters.
- Added: dependency-free quality gate runner with evidence, CI example and a confirmed in-editor run (trusted workspaces only).
- Added: project index, additive “Improve Project”, FinOps import, central Start command.
- Added: versioned offline AL guideline library (code style, naming, architecture, performance, events, errors, testing, security, upgrade, translations, analyzers, integration) in every project and context package.
- Added: “Complete AL Project” adds structure, rules and checks to an AL project you created yourself (e.g. with `AL: Go!`). The extension starts no Microsoft command.
- Fixed: files that AL tools write while a preview is open (symbols, snapshots, launch.json) no longer make the preview outdated.
- Added: “Check Readiness”; AL compiler, analyzers and .NET are detected automatically.
- Added: confirmed updates of unchanged generated documentation, status bar hint, reasoned findings in “Improve Project”, wizard draft resume.
- Added: complete ControlAddIn starter (host page, AL handler, permission set) and UI/CSS tests.
- Changed: all V1 commands remain. Standard and Modular now use the same architecture engine and create only the folders they need.

## 1.0.4 – 2026-11-02

- Removed automatic Microsoft AL: Go! integration, background waiting, persisted order journal and experimental integration command.
- Clarified commands for setting up an already opened AL project and for independently creating a scaffold.
- Preserved safe project inspection, conflict-aware preview, AL project structure and agent-ready Markdown templates.
- Updated README, Marketplace metadata and tests to match the supported manual workflow.
- Added `npm run clean:release` for generated artifacts and outdated VSIX packages.

## Previous releases

Earlier releases experimented with Microsoft AL project handoff. That experimental workflow is no longer supported.
