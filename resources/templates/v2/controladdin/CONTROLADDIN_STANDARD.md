# ControlAddIn-Entwicklungsstandard (Regelprofil CA, Version 1.0)

Verbindlich vor jeder Arbeit an Oberfläche oder AL-JS-Bridge.

**Verbindlichkeit:** Für interaktive Workspaces sind alle Regeln Pflicht, keine Empfehlungen. Für kleine eingebettete Elemente gelten mindestens CA-01, CA-02, CA-07, CA-09, CA-10 und CA-11.

**Geltung:** interaktive Workspaces, Dashboards und Cockpits. Bei kleinen eingebetteten Steuerelementen darf eine Regel als *nicht anwendbar* gelten; Regel-ID und Begründung in der Tabelle „Abweichungen“ am Ende festhalten. Abweichungen nie stillschweigend. Bestehende Oberflächen nicht ungefragt überarbeiten.

## Design (Pflicht)
- **CA-01** Ruhig, großzügig, BC-nah (Fluent-inspiriert): klare Typografie, konsistente Abstände, sparsame funktionale Animationen. Keine Kachel-/Kartenwände, keine dekorativen Farblinien, keine redundanten Überschriften, Begrüßungen oder Mandanteninfos. Karten nur mit konkretem Nutzen. Diagramme ohne Farbverläufe. Keine unnötigen externen UI-Abhängigkeiten.
- **CA-02** Light und Dark über zentrale Design-Tokens, ausreichender Kontrast, lesbare Icons. Theme-Wechsel ohne Verlust des Arbeitszustands. Keine fest verdrahteten hellen Flächen, keine unsichtbaren Tooltip-Texte. BC stellt der Iframe kein verlässliches Theme bereit: System-Einstellung als Vorgabe plus sichtbare Theme-Auswahl.
- **CA-03** Fokusmodus für umfangreiche Bereiche mit sichtbarer Aktion zum Öffnen und Verlassen, Escape soweit konfliktfrei, Zustand bleibt, sauberes Resize. Iframe-Grenzen respektieren; kein vorgetäuschtes browserweites Vollbild.
- **CA-04** Schmale fixierte Navigation, Hauptaktionen immer erreichbar, keine verschachtelten Scrollbereiche, kein horizontaler Überlauf. Responsive, Tastaturbedienung, sichtbarer Fokus, `prefers-reduced-motion`.

## Interaktion (Pflicht)
- **CA-05** Drilldown aus Kennzahlen, Diagrammen und Listen auf exakt passende Datensätze mit **demselben Filterkontext** wie die angezeigte Zahl; Anzahl nachvollziehbar, Filter konsistent, Zurücksetzen vorhanden. Keine Dummy-Aktionen. BC-Standardseiten nutzen, wo fachlich sinnvoll.
- **CA-06** Dialoge: X, Escape, Klick außerhalb soweit sinnvoll. Ungespeicherte Änderungen immer schützen, auch bei Navigation und Fokusmodus-Wechsel. Fokus nach Schließen zurückgeben, kein Doppel-Submit, destruktive Aktionen bestätigen.
- **CA-07** Loading, Empty, Error und Success abbilden; Retry nur wenn sicher; keine blockierende Oberfläche, keine erfundenen Fortschrittswerte. Tooltips nicht abgeschnitten; Zahlen, Einheiten, Legenden fachlich korrekt.
- **CA-08** Große Datenmengen: bedarfsgerechte Abfragen, Pagination/Virtualisierung, entprellte Filter, keine Volltabellen-Übertragung. Veraltete Antworten überschreiben nie neuere Zustände. Performance mit repräsentativen Daten messen.

## Technik (Pflicht)
- **CA-09** AL verantwortet Geschäftslogik, Berechtigungen, Mandantentrennung, Validierung und Buchung; JS nur Darstellung und Interaktion. JS ist keine Sicherheitsgrenze.
- **CA-10** Versionierter Bridge-Vertrag mit Ready-Handshake, Anfrage-/Antwort-Korrelation, Fehlerantworten, Payload-Prüfung, Resize, Cleanup und Wiederinitialisierung.
- **CA-11** Ressourcen lokal bündeln, keine CDN-Aufrufe, keine Secrets im Browser, DOM über Textknoten statt ungeprüftem HTML. Standardbausteine wiederverwenden statt pro Ansicht kopieren. BC-Prozesse und Berechtigungen nie umgehen; die Initialisierung der Oberfläche ändert keine Daten.

## Nachweise
Automatisch: `js-syntax`, `bridge`, `references`. Manuell mit Datum und Fingerprint: Theme/Kontrast, Resize/Fokus, Navigation/Scroll, Filter/Drilldown, Dirty-Dialog, Tooltips, Loading/Error/Empty, Bridge-Lifecycle im **echten BC-Client**, Berechtigungsgrenzen, Performance. Ein Browser-Mock belegt keine BC-Kompatibilität. Nicht durchführbare Pflichtprüfungen gelten als `blocked`, nie als bestanden.

## Abweichungen
| Regel | Status (nicht anwendbar / Abweichung) | Begründung | Datum |
|---|---|---|---|
