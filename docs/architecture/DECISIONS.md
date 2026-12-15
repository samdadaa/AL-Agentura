# Verbindliche Produktentscheidungen
| ID | Entscheidung | Begründung |
|---|---|---|
| D-001 | AL/Business Central exklusiv im MVP | Fachliche Qualität statt generischem Sprachsupport |
| D-002 | Kein KI-Modell in der Extension | Offline, keine API-Kosten, externe Agenten separat |
| D-003 | Neues Projekt inklusive `.code-workspace` | Start ohne manuelle Workspace-Vorbereitung |
| D-004 | Bestehende Projekte nicht destruktiv ergänzen | Keine Datenverluste oder ungewollte Refactorings |
| D-005 | Standard- und modulare AL-Struktur | Kleine und größere Apps unterstützen |
| D-006 | Root-AGENTS, TODO, Anleitung, modulare docs | Einstieg für Mensch und Agent |
| D-007 | Erst Modulübersicht, dann Fachdetails | Keine erfundene Codeinterpretation |
| D-008 | Eigene MD-Vorlagen später unverändert importierbar | Anwenderkontrolle und Wiederverwendung |
| D-009 | Vorlagen deklarativ; keine beliebige Ausführung | Sicherheit und Testbarkeit |
| D-010 | Vorschau vor Dateischreibvorgängen | Transparenz und Kontrolle |
| D-011 | Kein automatisches Abarbeiten offener Tickets | Mensch wählt Agentenauftrag |
| D-012 | Lokale F5-/VSIX-Tests vor Marketplace | Frühes Testen ohne Veröffentlichung |
| D-013 | Versioniertes Manifest-Schema 1, explizite geordnete Profilkomposition ohne Overrides | Validierbare Daten; siehe [ADR 0001](adr/0001-template-manifest-contract.md), EXT-002 zur Prüfung |
| D-014 | Projektanalyse nur lesend, EXT-004 liefert Strukturpläne; allgemeine Anwendung über EXT-009 | Scanlücken und Bestand schützen; [ADR 0002](adr/0002-readonly-inspection-structure-plans.md), zur Prüfung |
| D-015 | EXT-005: bestätigte Neuanlage nur in fehlenden lokalen file-Zielen, keine Bestandsanwendung | Race im providerübergreifenden Copy-Fallback vermeiden; [ADR 0003](adr/0003-new-project-creation.md), zur Prüfung |
| D-016 | Explizit gewählter Microsoft-Erstellungsmodus schließt Ergänzung und Workspace-Öffnung automatisch ein; D-010 gilt dort ohne weitere Bestätigung | Nutzerauftrag, unveränderter Dateischutz und fensterübergreifender Verbrauchsnachweis; früherer Microsoft-Integrationsentwurf (entfernt), zur Prüfung |
| D-017 | Bestands-Setup ergänzt nach vollständiger Vorschau, Zustimmung und erneutem Planvergleich ausschließlich fehlende lokale Ziele; Modulbelege statt Fachsemantik | EXT-008 bis EXT-010 gemeinsam ausgewählt; [ADR 0005](adr/0005-existing-project-generation.md), zur Prüfung |
| D-018 | V1 verwendet hashgebundene technische Release-Nachweise, echte Restricted-/Installationshosts und manuellen Marketplace-Upload | Erweiterter EXT-011-Nutzerauftrag; Publisher und MIT bestätigt; [ADR 0006](adr/0006-v1-quality-release.md) |

D-019: Microsoft-Fortsetzungen benötigen einen ausdrücklich ausgewählten Zielroot und dürfen ausschließlich im Fenster dieses Roots laufen; die frühere Bestandsroot-Heuristik aus ADR 0004 entfällt. Beide modularen Neuanlagen erzeugen sofort Modul-MDs, alle schreibenden Projektabläufe eine fehlende README. früherer Microsoft-Integrationsentwurf (entfernt).

D-020: V2 – versionierte Architektur-Spezifikation, ein Gate-Runner für Extension/Konsole/CI, Prozessstart nur im bestätigten Gate-Befehl; [ADR 0007](adr/0007-v2-scope.md), zur Prüfung.

D-021: V2-Nachbesserung – zentrale AL-Regeln, eine Engine für alle Profile, keine Übergabe an `AL: Go!` (der Nutzer legt das Projekt an), Readiness im Gate-Runner, eng begrenzte bestätigte Dokument-Updates; [ADR 0008](adr/0008-v2-remediation.md), zur Prüfung.
