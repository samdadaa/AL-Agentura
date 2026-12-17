# Visual Studio Marketplace – AL Agentura v2.2.0

## Produktumfang

AL Agentura ergänzt ein vom Nutzer angelegtes AL-Projekt (z. B. mit Microsoft AL: Go!) um Struktur, AL-Regeln, Agenten-Kontext und Quality Gates. **Keine automatische Übergabe von Microsoft AL: Go!, keine Auftragsjournale, keine Fensterüberwachung.**

Publisher: `SamerDadah` · Extension-ID: `al-agentura` · Version: `2.2.0` · Lizenz: MIT · VS Code Desktop ab 1.90.

### Marketplace-Kurzbeschreibung

Entspricht `description` in `package.json`: From ticket to reviewed AL code for Business Central: project structure, focused context, agent handover and quality gates.

### Kurzfunktionen

- Complete an AL project you created yourself: preview, conflict protection, nothing overwritten
- Standard, modular or custom architecture, optional test app and ControlAddIn starter
- Offline AL guideline library, AGENTS.md and per-ticket context packages
- Readiness check and quality gates (AL compiler, analyzers, tests, UI mock)
- Ticket management on plain `TODO.md` files, also across a monorepo
- Send selected tickets to Codex, GitHub Copilot or Claude Code (see README for what each one supports)
- No automatic Microsoft AL: Go! integration, no telemetry, no AI

## Veröffentlichung

**Jeder Stand, der installiert oder verteilt wird, braucht eine eigene Versionsnummer.** VS Code entpackt nach `<publisher>.<name>-<version>`. Liegt dieser Ordner schon vor (auch verwaist, ohne Eintrag in `extensions.json`), wird er bei einer Marketplace-Installation weiterverwendet und das Update trotzdem als erfolgreich gemeldet. Ein Testpaket unter der späteren Release-Nummer hat so in 2.0.0 die Oberfläche verschwinden lassen.

1. `npm ci && npm run compile && npm test` erfolgreich ausführen.
2. `npm run package` erzeugt `al-agentura-2.2.0.vsix`.
3. Optional den erweiterten Qualitätspfad mit `npm run verify` durchführen; die Host-Suites benötigen VS Code auf dem ausführenden Rechner.
4. VSIX lokal installieren (`code --install-extension al-agentura-2.2.0.vsix`, am besten in einem eigenen Profil mit `--profile`) und den Workflow `AL: Go!` → Seitenleiste „AL Agentura“ → *Projekt ergänzen* mit einem Testprojekt prüfen.
5. Auf `main` mergen, damit Logo und Links (`raw/HEAD/…`, `blob/HEAD/…`) im Marketplace stimmen. Danach, ohne weitere Änderung, die geprüfte VSIX hochladen.
6. Im [Publisher-Portal](https://marketplace.visualstudio.com/manage) beim Publisher `SamerDadah` die **bestehende** Extension über „… → Update“ aktualisieren und die VSIX wählen. Kein neues Marketplace-Produkt anlegen. Alternativ: `npx @vscode/vsce publish --packagePath al-agentura-2.2.0.vsix` mit einem Personal Access Token (Azure DevOps, Organisation *All accessible organizations*, Scope *Marketplace → Manage*).
7. Nach „Verifying“ (einige Minuten) die Marketplace-Seite prüfen: Logo, README, Version, Changelog. Ein Fehlerstand lässt sich nur durch eine neue Version ersetzen; deshalb zuerst Schritt 4.

Hinweis: `npm run clean:release` entfernt `out`, `artifacts`, `.vscode-test` und alte VSIX-Pakete. Danach muss neu kompiliert und paketiert werden.

Die README enthält seit 2.2.0 keine Screenshots: Die Aufnahmen zeigten einen älteren Stand. Neue Bilder gehören nach `assets/screenshots/` und müssen im README verlinkt sein (`tests/manual-profile.test.cjs`).

Vor Upload README, GitHub-URL, Icon und Lizenz im Paket kontrollieren. Microsoft AL Language darf installiert sein, wird aber von AL Agentura nicht automatisch aufgerufen.
