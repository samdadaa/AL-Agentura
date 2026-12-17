# TODO — Native Agent Dispatch (Zielversion 2.2.0)

Branch `feature/native-agent-dispatch`. Auftrag: ausgewählte Tickets aus dem Ticket Management an die originale Oberfläche eines installierten Agenten übergeben. Nicht im Umfang: eigene Chatoberfläche, CLI/Headless, API-Keys, Clipboard- oder Tastatur-Automatisierung, mehrere Sitzungen je Auswahl, Veröffentlichung, Merge.

Status: Open → In Progress → In Review (technisch umgesetzt) → Done (Abnahme durch den Benutzer).

## AD-001 — Machbarkeit je Agent belegen
**Status:** In Review
**Priorität:** High

### Anforderungen
- [x] Befehle, Parameter, URI-Handler von Claude Code, Codex und Copilot im installierten Code geprüft.
- [x] Praktischer Nachweis im isolierten VS Code: Codex, Claude Code.
- [x] Praktischer Nachweis Copilot (Test durch den Benutzer).

### Akzeptanzkriterien
- [x] Compatibility Matrix unterscheidet vollständig, eingeschränkt und nicht unterstützt.

### Nachweise
- Codex 26.51212.42035: isolierter VS Code, neuer Thread startet selbst, zwei Tickets aus dem Panel bearbeitet (17.12.2026).
- Claude Code 2.1.347: neuer Tab, nur vorausgefüllt (Bildschirmfoto).
- Copilot 0.75.0: Schnittstelle im Quelltext von VS Code geprüft; der Benutzer hat am 17.12.2026 bestätigt, dass alle drei Agenten funktionieren.

## AD-002 — Kontextpaket für die Übergabe wiederverwenden
**Status:** In Review
**Priorität:** High

### Anforderungen
- [x] Eine Funktion für manuelles Paket und Übergabe.
- [x] Übergabe verweist auf Dateien statt sie einzubetten; selbst geladene Anweisungen nicht wiederholen.
- [x] Wortgleiche Abschnitte mehrerer Tickets nur einmal.

### Akzeptanzkriterien
- [x] Alle Anforderungen und Akzeptanzkriterien bleiben erhalten (Test).

### Abhängigkeiten
AD-001

### Nachweise
- `tests/agents.test.cjs`; Prompt-Größe 10 262 → 1 623 Zeichen (Beispiel, nur Prompt).

## AD-003 — Agenten erkennen und übergeben
**Status:** In Review
**Priorität:** High

### Anforderungen
- [x] Erkennung ohne Aktivierung fremder Erweiterungen, Cache bis zur Änderung.
- [x] Je Agent ein kleiner Adapter; Ausfall eines Agenten blockiert die anderen nicht.
- [x] Abhängigkeiten und Reihenfolge, Schutz vor Doppelversand, Workspace Trust.

### Akzeptanzkriterien
- [x] Ein Ticketstatus wird durch die Übergabe nicht geändert.

### Abhängigkeiten
AD-002

### Nachweise
- `tests/agents.test.cjs`, `tests/host/dispatch.cjs`; dort gefunden und behoben: Doppelklick löschte die Erfolgsmeldung.

## AD-004 — Ticket Management: Auswahl und „Send to Agent“
**Status:** In Review
**Priorität:** High

### Anforderungen
- [x] Ein oder mehrere offene Tickets auswählen; Aktion in Liste und Details.
- [x] Agentenauswahl nur bei mehreren Agenten; letzter erfolgreicher Agent vorausgewählt.
- [x] Kurze Status- und Fehlermeldungen.

### Akzeptanzkriterien
- [x] Keine neue Seite, kein Dialog, hell und dunkel lesbar.

### Abhängigkeiten
AD-003

### Nachweise
- Bildschirmfotos Liste (dunkel, hell) und Details (hell) aus dem echten VS Code. Schmale Breite nicht gesondert geprüft.

## AD-005 — Tests, Dokumentation, Nachweise
**Status:** In Review
**Priorität:** Normal

### Anforderungen
- [x] Unit- und Host-Tests; `npm run verify`.
- [x] ADR, Modulbeschreibung, README, Changelog, Sicherheit.

### Akzeptanzkriterien
- [x] Nicht Geprüftes ist benannt.

### Abhängigkeiten
AD-004

### Nachweise
- `npm run verify` am 17.12.2026 bestanden: 182 Unit-Tests, Audit, Host (alle, restricted, installed), Paket 2.2.0, Release-Check.
- **Offen:** Windows/Linux, Remote, Mehrfach-Workspace, Benutzerabnahme.

