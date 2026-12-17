# ControlAddIn development standard (rule profile CA, version 1.0)

Binding before any work on the user interface or the AL-JS bridge.

**Binding force:** for interactive workspaces all rules are mandatory, not recommendations. For small embedded elements at least CA-01, CA-02, CA-07, CA-09, CA-10 and CA-11 apply.

**Scope:** interactive workspaces, dashboards and cockpits. For small embedded controls a rule may count as *not applicable*; record rule ID and reason in the "Deviations" table at the end. Never deviate silently. Do not rework existing user interfaces unasked.

## Design (mandatory)
- **CA-01** Calm, generous, close to BC (Fluent-inspired): clear typography, consistent spacing, sparing functional animations. No walls of tiles/cards, no decorative colour lines, no redundant headings, greetings or company info. Cards only with a concrete benefit. Charts without colour gradients. No unnecessary external UI dependencies.
- **CA-02** Light and dark via central design tokens, sufficient contrast, readable icons. Changing the theme must not lose the working state. No hard-wired light surfaces, no invisible tooltip texts. BC gives the iframe no reliable theme: system setting as default plus a visible theme choice.
- **CA-03** Focus mode for extensive areas with a visible action to open and leave it, Escape as far as conflict-free, state stays, clean resize. Respect iframe limits; no faked browser-wide full screen.
- **CA-04** Narrow fixed navigation, main actions always reachable, no nested scroll areas, no horizontal overflow. Responsive, keyboard operation, visible focus, `prefers-reduced-motion`.

## Interaction (mandatory)
- **CA-05** Drilldown from key figures, charts and lists to exactly matching records with **the same filter context** as the displayed number; count traceable, filters consistent, reset available. No dummy actions. Use BC standard pages where it makes sense in business terms.
- **CA-06** Dialogs: X, Escape, click outside where sensible. Always protect unsaved changes, also on navigation and focus mode switch. Return focus after closing, no double submit, confirm destructive actions.
- **CA-07** Cover loading, empty, error and success; retry only when safe; no blocking surface, no invented progress values. Tooltips not cut off; numbers, units, legends correct in business terms.
- **CA-08** Large data volumes: queries on demand, pagination/virtualisation, debounced filters, no full table transfer. Stale answers never overwrite newer states. Measure performance with representative data.

## Technology (mandatory)
- **CA-09** AL is responsible for business logic, permissions, tenant separation, validation and posting; JS only for display and interaction. JS is no security boundary.
- **CA-10** Versioned bridge contract with ready handshake, request/response correlation, error responses, payload validation, resize, cleanup and re-initialisation.
- **CA-11** Bundle resources locally, no CDN calls, no secrets in the browser, DOM via text nodes instead of unchecked HTML. Reuse standard building blocks instead of copying per view. Never bypass BC processes and permissions; initialising the user interface changes no data.

## Evidence
Automatic: `js-syntax`, `bridge`, `references`. Manual with date and fingerprint: theme/contrast, resize/focus, navigation/scroll, filter/drilldown, dirty dialog, tooltips, loading/error/empty, bridge lifecycle in the **real BC client**, permission boundaries, performance. A browser mock proves no BC compatibility. Mandatory checks that cannot be carried out count as `blocked`, never as passed.

## Deviations
| Rule | Status (not applicable / deviation) | Reason | Date |
|---|---|---|---|
