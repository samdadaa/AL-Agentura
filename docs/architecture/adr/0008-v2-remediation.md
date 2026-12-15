# ADR 0008 — V2-Nachbesserung: Development Readiness

Status: umgesetzt, Abnahme offen (14.12.2026). Auftrag: [TODO2_FIX.md](../../../TODO2_FIX.md). Ergänzt ADR 0007.

## Kontext
Erzeugte Projekte waren nach fachlicher Prüfung nicht entwicklungsbereit: kaum AL-Regeln, keine Microsoft-Übergabe, Werkzeuge nur per Umgebungsvariablen, ControlAddIn ohne AL-Seite.

## Entscheidungen
1. **Regelbibliothek** in `resources/templates/al-guidelines/` (eigene Formulierungen mit Quellen und Ebene). Jedes Projekt erhält sie; Kontextpakete behandeln sie als Pflicht.
2. **Eine Architecture Engine** für alle Profile. Damit weicht „Standard“ bewusst von ADR 0007 ab (V1-Profilergebnis mit allen Objektordnern entfällt).
3. **Keine Übergabe an `AL: Go!`** (Nutzerentscheidung 14.12.2026). Eine umgesetzte fortsetzbare Übergabe ist im manuellen Test zweimal gescheitert (Fortsetzung nicht wahrgenommen; Vorschau durch gleichzeitig entstehende Dateien veraltet). `al.go` nimmt keine Parameter, meldet kein Ergebnis und lädt das Fenster neu; dieselbe Klasse Fehler gab es schon in V1. Der Nutzer legt das Projekt selbst an, „Complete AL Project“ ergänzt das offene Projekt. Nicht wieder einführen ohne ein offizielles Fertig-Signal von Microsoft.
4. **AL-Quellen beim Ergänzen** nur, wenn das Projekt außer `HelloWorld.al` keinen eigenen AL-Code enthält, sonst als `.al.template`. Ausschließlich `create`. Von AL-Werkzeugen erzeugte Dateien zählen nicht als Bestandsänderung (`core/volatileEntries.ts`).
5. **Werkzeugerkennung und Readiness** liegen im Gate-Runner (`--doctor`), damit Extension, Konsole und CI dieselbe Logik nutzen. Projektdateien beeinflussen nie, welches Programm startet; ein `dotnet` im Projektordner wird ignoriert.
6. **Dokument-Updates** über einen zweiten, engen Writer (`generation/updateDocuments.ts`): nur unveränderte erzeugte Dateien, fehlende Dateien, ein markierter Abschnitt in `AGENTS.md` und auf Rückfrage `al-agentura.json`; jeweils nach Auswahl, Bestätigung, Gleichheitsprüfung gegen die Vorschau und mit Protokoll. Damit ist die Aussage „keine Updates vorhandener Dateien“ aus V2 eingeschränkt.
7. **Prozessstart** bleibt auf `commands/qualityGates.ts` beschränkt; `--doctor` startet selbst kein Programm.

## Folgen und Grenzen
`AL: Go!` mit Fensterwechsel, Windows/Linux, AL-Tests in einer Sandbox und der BC-Client sind nicht automatisiert geprüft.
