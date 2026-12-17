import { ArchitectureSpec } from '../architecture/spec';
import { moduleDocPath } from '../architecture/documents';
import { moduleFolder } from '../architecture/planner';
import { describeMeasurement, Measurement, measure } from './measure';
import { ProjectIndex } from '../intelligence/index';
import { Gate, gatesFor } from '../quality/gates';
import { AL_STANDARD_PATH, guidelinePath, guidelineSelection } from '../guidelines';
import { allowsPackage, broadReading } from './conflicts';
import { ConfirmedObject, namedObject, plain } from './standard';
import { entryObjects, folderMap, MAX_ENTRIES, RelatedFile } from './relevance';
import { carriesNothing } from './documents';
import { asksForUi, changeText, excludesUi, isDocumentationOnly, isTicketMaintenance } from './intent';
import { compactTicket, dependencyNames, openContradictions, standardObjects, subjectText } from './focus';
import { isFinished, mission, ticketStatus } from './status';
import { Ticket } from './ticket';
import { L } from '../locale';

export const DEFAULT_BUDGET = 60000;
export interface ContextInput {
  readonly ticket: Ticket;
  readonly modules: readonly string[];
  /** Documentation that may be embedded, keyed by project path. */
  readonly documents: Readonly<Record<string, string>>;
  readonly index: ProjectIndex;
  readonly spec?: ArchitectureSpec;
  /** Users of the entry objects, as reported by the AL language service. */
  readonly related?: readonly RelatedFile[];
  /** Tickets the chosen ones depend on; one line each, never their text. */
  readonly prerequisites?: readonly { readonly id: string; readonly title: string; readonly status?: string }[];
  /** The project's harness: its gates, and whether its runner judges applicability from the changes. */
  readonly harness?: { readonly gates: readonly Gate[]; readonly adaptive: boolean; readonly folder?: string; readonly baseline?: boolean };
  /** Set when the chosen folder lies below the project root: all paths are relative to that root. */
  readonly base?: { readonly name: string; readonly chosen: string };
  /** Rules of other levels that apply in addition: above the root or next to the chosen app. */
  readonly inherited?: { readonly required: readonly string[]; readonly optional: readonly string[] };
  /** Guessed standard objects that the symbols confirmed. */
  readonly confirmed?: readonly ConfirmedObject[];
  /** Why guessed standard objects could not be checked. */
  readonly unconfirmedBecause?: string;
  /** Contradictions the ticket file shows, and prerequisites known to be missing. */
  readonly clarify?: readonly string[];
  /** Where the chosen tickets stand in their file, counted from 1. */
  readonly sections?: { readonly file: string; readonly places: readonly { readonly id: string; readonly from: number; readonly to: number }[] };
  readonly gaps?: readonly string[];
  /** Budget in characters. */
  readonly budget?: number;
  /**
   * For an agent working in the project: documents are named to be read there instead of being embedded.
   * `loaded` are instructions the agent reads by itself and that are therefore not repeated.
   */
  readonly reference?: { readonly loaded: readonly string[] };
}
export interface ContextPackage {
  readonly text: string;
  /** The ticket asks for nothing but editing its own section. */
  readonly ticketOnly?: boolean;
  readonly included: readonly string[];
  readonly omitted: readonly { readonly path: string; readonly reason: string }[];
  readonly missing: readonly string[];
  readonly warnings: readonly string[];
  readonly measurement: Measurement;
  /** Same input before selection (all documents), for a like-for-like comparison. */
  readonly baseline: Measurement;
  readonly sourcePaths: readonly string[];
  readonly usage: ContextUsage;
}
export interface Share { readonly files: number; readonly characters: number; }
export interface ContextUsage {
  readonly budget: number;
  /** Embedded documents only; the ticket, headings and path lists are the rest of the package. */
  readonly mandatory: Share;
  readonly optional: Share;
  readonly duplicates: number;
  readonly droppedForBudget: Share;
  readonly overflow: number;
}

export const STANDARD_PATH = 'docs/engineering/CONTROLADDIN_STANDARD.md';
const BRIDGE_PATH = 'docs/engineering/CONTROLADDIN_BRIDGE.md';
const SECRET = /-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:password|client[-_]?secret|api[-_]?key|access[-_]?token)["']?\s*[:=]\s*["'][^"'$<{\s]{8,}["']/i;
const MAX_PATHS = 100;

/**
 * The harness decides which gates apply. A runner that judges the real changes gets the instruction to do
 * so; an older one runs everything, so nothing may be left out here.
 */
function gateLines(gates: readonly Gate[], harness: boolean, adaptive: boolean, ui: boolean, folder: string | undefined, finished: boolean, baseline: readonly string[]): string[] {
  const manual = gates.filter(gate => gate.type === 'manual');
  const listed = adaptive && !ui ? manual.filter(gate => !gate.appliesTo) : manual;
  const automatic = gates.filter(gate => gate.type !== 'manual').map(gate => gate.id);
  return [
    ...(folder === undefined ? [] : [L(`- Das Harness liegt ${folder ? `in \`${folder}/\`` : 'im Projektstamm'}; Befehle dort ausführen.`, `- The harness lies ${folder ? `in \`${folder}/\`` : 'in the project root'}; run commands there.`)]),
    ...(finished ? [L('- Erneut ausführen nur, wenn du etwas änderst oder ein Nachweis fehlt oder veraltet ist.', '- Run again only if you change something or evidence is missing or outdated.')] : []),
    // A baseline tells the changes of this ticket from what was already uncommitted before.
    ...(adaptive && baseline.length ? [L(`- Unmittelbar vor der ersten Änderung ${baseline.map(id => `\`node harness/run.mjs --baseline ${id}\``).join(', ')} ausführen${baseline.length > 1 ? ' (je Ticket vor dessen erster Änderung)' : ''}. Prüfen mit \`node harness/run.mjs --evidence --since-baseline <Ticketnummer>\`: Das Harness wertet nur die Änderungen seit diesem Stand aus (\`not_applicable\` zählt nicht als bestanden).`, `- Right before the first change run ${baseline.map(id => `\`node harness/run.mjs --baseline ${id}\``).join(', ')}${baseline.length > 1 ? ' (per ticket before its first change)' : ''}. Verify with \`node harness/run.mjs --evidence --since-baseline <ticket number>\`: the harness judges only the changes since that state (\`not_applicable\` does not count as passed).`),
      L('- Die Prüfungen gelten dem ganzen Projekt: Fehler, die schon vorher bestanden, als vorbestehend benennen, weder verschweigen noch als behoben melden.', '- The checks judge the whole project: name errors that existed before as pre-existing, neither hide them nor report them as fixed.')]
    : adaptive ? [L('- Vor der ersten Änderung `git rev-parse HEAD` merken. Prüfen mit `node harness/run.mjs --evidence --since <dieser Commit>`; das Harness wertet anhand der echten Änderungen aus, was gilt (`not_applicable` zählt nicht als bestanden).', '- Note `git rev-parse HEAD` before the first change. Verify with `node harness/run.mjs --evidence --since <that commit>`; the harness decides from the real changes what applies (`not_applicable` does not count as passed).')]
      : harness ? [L(`- \`node harness/run.mjs --evidence\` ist maßgeblich und führt die Pflichtgates aus (${automatic.length} automatisch).`, `- \`node harness/run.mjs --evidence\` is authoritative and runs the required gates (${automatic.length} automatic).`)]
        : [L(`- Pflichtgates: ${automatic.join(', ')}.`, `- Required gates: ${automatic.join(', ')}.`)]),
    ...(listed.length ? [L(`- Manuell Pflicht: ${listed.map(gate => gate.id).join(', ')}.`, `- Required manually: ${listed.map(gate => gate.id).join(', ')}.`)] : []),
    ...(listed.length < manual.length ? [L('- Weitere manuelle Prüfungen nur, wenn das Harness sie nach der Änderung verlangt.', '- Further manual checks only if the harness asks for them after the change.')] : []),
    ...(harness ? [L('- Ergebnis je Gate steht in `harness/evidence/latest.json` (`pass`, `fail`, `blocked`, `not_applicable`). `harness/run.mjs` nicht lesen, außer das Harness selbst ist fehlerhaft oder wird geändert.', '- The result per gate is in `harness/evidence/latest.json` (`pass`, `fail`, `blocked`, `not_applicable`). Do not read `harness/run.mjs` unless the harness itself fails or is being changed.')] : []),
    L('- Nicht Ausgeführtes als offen melden, nie als bestanden.', '- Report what was not executed as open, never as passed.')
  ];
}

function readingNote(agents: string | undefined, broad: readonly string[]): string[] {
  if (broad.length) return [L(`AGENTS.md verlangt zusätzlich vor jeder Änderung: ${broad.join(', ')}. Diese Projektregel gilt weiterhin.`, `AGENTS.md additionally requires before every change: ${broad.join(', ')}. This project rule still applies.`)];
  return [agents !== undefined && allowsPackage(agents) ? L('Diese Auswahl ersetzt laut AGENTS.md die allgemeine Pflichtlektüre.', 'According to AGENTS.md this selection replaces the general required reading.')
    : L('Weitere Projektdokumente nur bei konkretem Anlass öffnen; verbindliche Regeln aus AGENTS.md gelten weiter.', 'Open further project documents only for a concrete reason; binding rules from AGENTS.md still apply.'),
    L('Weitere Themenregeln nennt die Tabelle in AL_STANDARD.md, falls die Arbeit sie doch berührt.', 'Further topic rules are listed in the table in AL_STANDARD.md in case the work touches them after all.')];
}

/** Priority: mandatory rules > ticket > direct dependencies > optional details. */
export function buildContextPackage(input: ContextInput): ContextPackage {
  const budget = input.budget ?? DEFAULT_BUDGET;
  const documents = input.documents, index = input.index;
  const omitted: { path: string; reason: string }[] = [], missing: string[] = [], warnings: string[] = [], included: string[] = [];
  const sections: string[] = [], seenContent = new Set<string>();
  const required: string[] = [], optionalRefs: string[] = [];
  let used = 0, duplicates = 0;
  const share = () => ({ files: 0, characters: 0 });
  const shares = { mandatory: share(), optional: share(), dropped: share() };
  const count = (target: { files: number; characters: number }, content: string) => { target.files++; target.characters += [...content].length; };

  const selected = [...new Set(input.modules)].map(key => {
    const spec = input.spec?.modules.find(module => module.id === key || module.name === key);
    const found = index.modules.find(module => module.name === (spec?.name ?? key));
    if (!spec && !found) missing.push(L(`Modul ${key}`, `Module ${key}`));
    return { key, spec, folder: spec ? moduleFolder(input.spec!, spec) : found?.path };
  });
  const dependencies = [...new Set(selected.flatMap(item => item.spec?.dependsOn ?? []))]
    .map(key => input.spec!.modules.find(module => module.id === key)!).filter(module => !selected.some(item => item.spec?.id === module.id));

  // Chosen by what the ticket asks for, not by the checklist every ticket carries.
  const subject = subjectText(input.ticket.title, input.ticket.body);
  const documentationOnly = isDocumentationOnly(input.ticket.title, subject);
  // Editing its own ticket needs neither code rules nor anything about the code.
  const ticketOnly = isTicketMaintenance(input.ticket.title, subject);
  const addInUi = !documentationOnly && !ticketOnly && index.addIns.length > 0 && (asksForUi(input.ticket.title, subject) ||
    (!excludesUi(subject) && selected.some(item => item.folder && index.addIns.some(addIn => addIn.file.startsWith(`${item.folder}/`)))));

  const embed = (path: string, mandatory: boolean) => {
    const content = documents[path];
    if (content === undefined) { missing.push(path); if (mandatory) warnings.push(L(`Pflichtquelle fehlt: ${path}`, `Required source missing: ${path}`)); return; }
    if (input.reference) {
      if (input.reference.loaded.includes(path)) return;
      if (seenContent.has(content)) { duplicates++; return; }
      seenContent.add(content); included.push(path);
      (mandatory ? required : optionalRefs).push(path);
      return;
    }
    if (seenContent.has(content)) { duplicates++; omitted.push({ path, reason: L('Inhaltsgleich bereits enthalten.', 'Already included with identical content.') }); return; }
    if (SECRET.test(content)) { omitted.push({ path, reason: L('Mögliches Geheimnis; nicht übernommen.', 'Possible secret; not included.') }); warnings.push(L(`Mögliches Geheimnis in ${path}.`, `Possible secret in ${path}.`)); return; }
    if (!mandatory && used + content.length > budget) { count(shares.dropped, content); omitted.push({ path, reason: L('Budget erreicht; bei Bedarf direkt lesen.', 'Budget reached; read directly if needed.') }); return; }
    count(mandatory ? shares.mandatory : shares.optional, content);
    seenContent.add(content); used += content.length; included.push(path);
    sections.push(L(`## Quelle: ${path}${mandatory ? ' (Pflicht)' : ''}\n\n${content.trim()}\n`, `## Source: ${path}${mandatory ? ' (required)' : ''}\n\n${content.trim()}\n`));
  };

  for (const path of input.inherited?.required.filter(item => item.startsWith('../')) ?? []) embed(path, true);
  embed('AGENTS.md', true);
  for (const path of input.inherited?.required.filter(item => !item.startsWith('../')) ?? []) embed(path, true);
  for (const path of ticketOnly ? [] : input.inherited?.optional ?? []) embed(path, false);
  // AL rules and project conventions are never traded against the budget.
  // Documentation needs no rules for writing code.
  const topics = documentationOnly || ticketOnly ? { required: [], optional: [] } : guidelineSelection(changeText(subject));
  const conditions = new Map<string, string>();
  if (!ticketOnly) embed(AL_STANDARD_PATH, true);
  if (!ticketOnly && documents[AL_STANDARD_PATH] === undefined) warnings.push(L('AL-Entwicklungsstandard fehlt: über „Improve Project“ ergänzen.', 'AL development standard is missing: add it via "Improve Project".'));
  // Without the standard there is no topic table either; the project conventions still count.
  const withStandard = !ticketOnly && documents[AL_STANDARD_PATH] !== undefined;
  // Project conventions stay where they say something about tickets.
  const conventions = !ticketOnly || /ticket/i.test(documents['docs/CONVENTIONS.md'] ?? '') ? ['docs/CONVENTIONS.md'] : [];
  for (const path of [...conventions, ...(withStandard ? topics.required : [])]) embed(path, true);
  if (topics.required.some(path => path.endsWith('SECURITY.md'))) embed('docs/SECURITY.md', false);
  // Candidates are named with the moment to open them. A test checklist makes the test rules one.
  const testing = guidelinePath('al/TESTING.md');
  const candidates = [...topics.optional, ...(!topics.required.includes(testing) && !topics.optional.some(item => item.path === testing) && /^#{2,}\s*Tests\b/im.test(input.ticket.body)
    ? [{ path: testing, when: L('beim Schreiben von Tests', 'when writing tests') }] : [])];
  for (const item of withStandard && !documentationOnly ? candidates : []) {
    if (documents[item.path] === undefined) continue;
    conditions.set(item.path, item.when);
    embed(item.path, false);
  }
  if (addInUi) {
    if (documents[STANDARD_PATH] !== undefined) embed(STANDARD_PATH, true);
    else { missing.push(STANDARD_PATH); warnings.push(L('ControlAddIn ohne Regelprofil: über „Improve Project“ ergänzen.', 'ControlAddIn without a rule profile: add it via "Improve Project".')); }
  }
  const many = (input.ticket.ids?.length ?? 0) > 1;
  const body = many ? shareSections(input.ticket.body) : { text: input.ticket.body, shared: 0 };
  duplicates += body.shared;
  const ticketSection = many ? `## Tickets (${input.ticket.ids!.length}): ${input.ticket.ids!.join(', ')}\n\n${compactTicket(body.text)}\n`
    : `## Ticket ${input.ticket.id}: ${input.ticket.title}\n\n${compactTicket(input.ticket.body)}\n`;
  used += ticketSection.length;
  sections.push(ticketSection);
  const optional = [...selected.flatMap(item => (item.spec ? [moduleDocPath(item.spec)] : [])), ...dependencies.map(moduleDocPath),
    'docs/QUALITY.md', ...(addInUi ? [BRIDGE_PATH] : []), 'docs/PROJECT.md', 'docs/INTERFACES.md', 'docs/ARCHITECTURE.md'];
  for (const path of ticketOnly ? [] : optional) {
    const content = documents[path];
    // A missing module document of a chosen module is still reported; other absent files are not.
    if (content === undefined) { if (path.startsWith('docs/modules/')) embed(path, false); continue; }
    if (!carriesNothing(path, content, input.spec)) embed(path, false);
  }

  const broad = input.reference ? broadReading(documents['AGENTS.md'] ?? '') : [];
  if (broad.length) warnings.push(L(`AGENTS.md verlangt vor jeder Änderung zusätzlich ${broad.join(', ')}. Das Paket kann diese Projektregel nicht verkürzen; „Kontextstand prüfen“ aktualisiert eine unverändert erzeugte AGENTS.md oder zeigt den Vergleich.`, `AGENTS.md additionally requires ${broad.join(', ')} before every change. The package cannot shorten this project rule; "Check Context Drift" updates an unchanged generated AGENTS.md or shows the comparison.`));
  if (input.prerequisites?.length) sections.push([L('## Abhängigkeiten', '## Dependencies'), '', ...input.prerequisites.map(item => L(`- ${item.id} ${item.title} (${item.status ?? 'ohne Status'})`, `- ${item.id} ${item.title} (${item.status ?? 'no status'})`)), ''].join('\n'));
  if (required.length || optionalRefs.length) sections.unshift([L('## Regeln und Dokumente im Projekt', '## Rules and documents in the project'), '',
    ...(required.length ? [L('Vor der ersten Änderung lesen (Pflicht):', 'Read before the first change (required):'), ...required.map(path => `- ${path}`)] : []),
    ...(optionalRefs.length ? ['', L('Nur bei Bedarf lesen:', 'Read only if needed:'), ...optionalRefs.map(path => `- ${path}${conditions.has(path) ? ` – ${conditions.get(path)}` : ''}`)] : []),
    '', ...(ticketOnly && !broad.length ? [] : readingNote(documents['AGENTS.md'], broad)), ...(input.inherited?.required.length ? [L('Bei Abweichungen gilt die näher an der App liegende Regel; verbindliche übergeordnete Vorgaben bleiben gültig.', 'Where they differ, the rule closer to the app applies; binding higher-level requirements stay valid.')] : []), ''].join('\n'));

  const folders = [...selected.map(item => item.folder), ...dependencies.map(module => moduleFolder(input.spec!, module))].filter(Boolean) as string[];
  const inScope = (file: string) => !folders.length || folders.some(folder => file.startsWith(`${folder}/`));
  const all = [...new Set([...index.objects.map(object => object.file), ...index.modules.flatMap(module => module.files)])].filter(inScope).sort();
  // Named modules give the scope; without them only what the ticket text points to is listed.
  const standard = standardObjects(subject);
  const hits = entryObjects(subject, index.objects.filter(object => inScope(object.file)),
    folders.length ? MAX_PATHS : MAX_ENTRIES * Math.min(3, input.ticket.ids?.length ?? 1));
  const confirmed = input.confirmed ?? [];
  const named = dependencyNames(input.ticket.body);
  const unmatched = named.filter(name => !confirmed.some(item => item.from === name));
  const guessed = standard.filter(name => !confirmed.some(item => plain(item.name) === plain(name)) && !named.some(item => plain(namedObject(item).name) === plain(name)));
  const listed = folders.length ? all : [...new Set(hits.map(object => object.file))];
  if (listed.length > MAX_PATHS) omitted.push({ path: L(`${listed.length - MAX_PATHS} weitere Quelldateien`, `${listed.length - MAX_PATHS} more source files`), reason: L('Liste auf 100 Pfade begrenzt.', 'List limited to 100 paths.') });
  const sourcePaths = listed.slice(0, MAX_PATHS);
  const words = selected.map(item => item.folder?.split('/').at(-1)?.toLowerCase()).filter(Boolean) as string[];
  const covered = sourcePaths.map(file => file.slice(file.lastIndexOf('/') + 1).split('.')[0].toLowerCase());
  const tests = index.tests.filter(file => words.length ? words.some(word => file.toLowerCase().includes(word))
    : covered.some(name => file.toLowerCase().includes(name))).slice(0, 20);
  // The project's own configuration is authoritative; the specification only stands in for a missing one.
  const gates = (input.harness?.gates ?? (input.spec ? gatesFor(input.spec).gates : [])).filter(gate => gate.required);
  // Only findings about files in scope (or app-wide ones) belong to this ticket.
  const issues = index.issues.filter(issue => !issue.path || sourcePaths.includes(issue.path) || /(^|\/)app\.json$/.test(issue.path)).slice(0, 20);
  if (issues.length && !ticketOnly) sections.push([L('## Bekannte Hinweise aus der Analyse', '## Known findings of the analysis'), '', ...issues.map(issue => L(`- ${issue.path || '.'}: ${issue.message.replace(/ \(auch ([^)]+)\)/, (match, other: string) => (sourcePaths.includes(other) ? match : ' (auch außerhalb des Ticket-Umfangs)'))}`, `- ${issue.path || '.'}: ${issue.message.replace(/ \(also ([^)]+)\)/, (match, other: string) => (sourcePaths.includes(other) ? match : ' (also outside the ticket scope)'))}`)), ''].join('\n'));
  // Each file once, with the objects it declares.
  const entry = (file: string) => {
    const objects = index.objects.filter(object => object.file === file)
      .map(object => `${object.type} ${object.id ?? ''} "${object.name}"${object.extends ? L(` erweitert "${object.extends}"`, ` extends "${object.extends}"`) : ''}`.replace('  ', ' '));
    return objects.length ? `- ${file} (${objects.join('; ')})` : `- ${file}`;
  };
  const scripts = [...new Set(index.addIns.flatMap(addIn => addIn.resources.filter(item => item.exists && /\.js$/i.test(item.path))
    .map(item => { const app = index.objects.find(object => object.file === addIn.file)?.app; return app ? `${app}/${item.path}` : item.path; })))].slice(0, 20);
  const related = (input.related ?? []).filter(item => !sourcePaths.includes(item.file));
  // A folder overview only helps in a large project where nothing pointed anywhere.
  const map = folders.length || sourcePaths.length || all.length <= 20 ? [] : folderMap(all, 6);
  const open = [...openContradictions(input.ticket.body, index.objects, index.complete), ...(input.clarify ?? [])];
  if (input.gaps?.length && !ticketOnly) sections.push([L('## Fehlende Voraussetzungen', '## Missing prerequisites'), '', ...input.gaps.map(text => `- ${text}`),
    L('- Davon Abhängiges als blockiert dokumentieren; nicht danach suchen und keinen Ersatz beschaffen.', '- Document what depends on them as blocked; do not search for them and do not obtain a substitute.'), ''].join('\n'));
  if (open.length) sections.push([L('## Vor dem Start klären', '## Clarify before starting'), '', ...open.map(text => `- ${text}`), ''].join('\n'));
  if (!ticketOnly) sections.push([folders.length ? L('## Gezielt lesen (Pfade, Inhalt nicht kopiert)', '## Read specifically (paths, content not copied)') : L('## Einstiegspunkte (aus dem Tickettext; Inhalt nicht kopiert)', '## Entry points (from the ticket text; content not copied)'), '',
    ...(folders.length ? [] : [L('Unvollständig: Von hier aus auch Aufrufer, verwendete Objekte, Oberfläche und Tests prüfen, auch in anderen Ordnern.', 'Incomplete: from here also check callers, used objects, user interface and tests, also in other folders.'), '']),
    ...(sourcePaths.length ? sourcePaths.map(entry) : [folders.length ? L('- Keine Quelldateien zugeordnet.', '- No source files assigned.') : L('- Kein vorhandenes Objekt im Projekt passt zum Ticket.', '- No existing object in the project matches the ticket.')]),
    ...(unmatched.length ? ['', L(`Im Ticket als Abhängigkeit genannt, keinem Symbol zugeordnet${input.unconfirmedBecause ? ` (${input.unconfirmedBecause})` : ''}: ${unmatched.join(', ')}.`, `Named in the ticket as dependency, not assigned to a symbol${input.unconfirmedBecause ? ` (${input.unconfirmedBecause})` : ''}: ${unmatched.join(', ')}.`)] : []),
    ...(confirmed.length ? ['', L('### In den Symbolen bestätigt', '### Confirmed in the symbols'), ...confirmed.flatMap(item => [L(`- ${item.kind} "${item.name}" (Base Application)${item.from && item.from !== item.name ? ` – im Ticket „${item.from}“` : ''}`, `- ${item.kind} "${item.name}" (Base Application)${item.from && item.from !== item.name ? ` – in the ticket "${item.from}"` : ''}`),
      ...item.events.map(event => `  - Event ${event}`)])] : []),
    ...(guessed.length ? ['', L(`Aus den Ticketbegriffen abgeleitet, nicht bestätigt${input.unconfirmedBecause ? ` (${input.unconfirmedBecause})` : ''}: ${guessed.join(', ')}.`, `Derived from the ticket terms, not confirmed${input.unconfirmedBecause ? ` (${input.unconfirmedBecause})` : ''}: ${guessed.join(', ')}.`)] : []),
    ...(related.length ? ['', L('### Verwendet Einstiegsobjekte (laut AL-Sprachdienst)', '### Used by the entry objects (according to the AL language service)'), ...related.map(item => L(`- ${item.file} (nutzt ${item.uses.map(name => `"${name}"`).join(', ')})`, `- ${item.file} (uses ${item.uses.map(name => `"${name}"`).join(', ')})`))] : []),
    ...(addInUi && scripts.length ? ['', L('### Oberfläche (ControlAddIn-Skripte)', '### User interface (ControlAddIn scripts)'), ...scripts.map(path => `- ${path}`)] : []),
    ...(map.length ? ['', L('### AL-Ordner (Anzahl Dateien)', '### AL folders (number of files)'), ...map.map(line => `- ${line}`)] : []),
    ...(tests.length ? ['', '### Tests', ...tests.map(path => `- ${path}`)] : []),
    ''].join('\n'));
  // "### ID: title" blocks carry one status each when several tickets were chosen.
  const statuses = many ? input.ticket.body.split(/^(?=### [A-Za-z][A-Za-z0-9]*-\d+: )/m).filter(Boolean).map(ticketStatus) : [ticketStatus(input.ticket.body)];
  const tickets = (input.ticket.ids ?? [input.ticket.id]).map((id, position) => ({ id, ...(statuses[position] ? { status: statuses[position] } : {}) }));
  const finished = tickets.every(ticket => isFinished(ticket.status));
  const harness = !!input.harness || !!input.spec?.features.includes('harness');
  sections.push([L('## Projektgrenzen', '## Project boundaries'), '',
    L('- Nur in diesem Projekt und seinen konfigurierten Apps und Abhängigkeiten arbeiten und suchen. Keine anderen Projekte, Nutzerordner oder den ganzen Rechner durchsuchen (z. B. `find /`, `find ~`, `mdfind`).', '- Work and search only inside this project and its configured apps and dependencies. Do not search other projects, user folders or the whole machine (e.g. `find /`, `find ~`, `mdfind`).'),
    L('- Keine Symbolpakete oder Quellcodes aus anderen Projekten verwenden oder kopieren, außer der Benutzer erlaubt es ausdrücklich.', '- Do not use or copy symbol packages or source code from other projects unless the user explicitly allows it.'), ''].join('\n'));
  if (documentationOnly) sections.push([L('## Aufgabenart', '## Kind of task'), '', L('- Reine Dokumentation: keine AL-, Skript- oder Konfigurationsdateien ändern; Quellcode nur lesen, um ihn richtig zu beschreiben.', '- Documentation only: change no AL, script or configuration files; read source code only to describe it correctly.'), ''].join('\n'));
  if (ticketOnly) {
    const places = input.sections?.places ?? [];
    sections.push([L('## Aufgabenart', '## Kind of task'), '',
      L('- Reine Ticketpflege: ausschließlich den eigenen Ticketabschnitt bearbeiten; Quellcode, Dokumentation, Konfiguration und andere Tickets nicht ändern.', '- Ticket maintenance only: edit the own ticket section and nothing else; do not change source code, documentation, configuration or other tickets.'),
      ...places.map(place => L(`- ${place.id}: Abschnitt in \`${input.sections!.file}\`, Zeile ${place.from} bis ${place.to} (vor dem Ändern an der Datei prüfen).`, `- ${place.id}: section in \`${input.sections!.file}\`, line ${place.from} to ${place.to} (verify against the file before editing).`)),
      L('- Status- und Datumsschreibweise der Ticketdatei beibehalten; „erledigt“ setzt nur der Mensch.', '- Keep the status and date spelling of the ticket file; only a human sets "done".'), ''].join('\n'));
    sections.push([L('## Prüfungen', '## Checks'), '',
      L('- Am Diff prüfen, dass nur der eigene Ticketabschnitt geändert ist.', '- Check in the diff that only the own ticket section changed.'),
      ...(harness ? [L('- `node harness/run.mjs` nur ausführen, wenn AGENTS.md oder das Ticket es verlangen; Build, Analyzer und Oberflächentests sind hier nicht anwendbar.', '- Run `node harness/run.mjs` only if AGENTS.md or the ticket requires it; build, analyzers and interface tests do not apply here.')] : []),
      L('- Nicht Ausgeführtes als offen melden, nie als bestanden.', '- Report what was not executed as open, never as passed.'), ''].join('\n'));
  } else if (gates.length) sections.push([L('## Prüfungen', '## Checks'), '', ...gateLines(gates, harness, !!input.harness?.adaptive, addInUi, input.base ? input.harness?.folder : undefined, finished, input.harness?.baseline ? tickets.map(ticket => ticket.id) : []), ''].join('\n'));
  else sections.push([L('## Prüfungen', '## Checks'), '', L('- Kein anwendbares Harness gefunden: keine Gate-Befehle erfinden. Build und Tests so weit ausführen, wie das Projekt es vorsieht, und Offenes benennen.', '- No applicable harness found: do not invent gate commands. Run build and tests as far as the project provides them and name what stays open.'), ''].join('\n'));

  const header = [L('# Kontextpaket', '# Context package'), '',
    L(`Auftrag: ${mission(tickets, gates.length > 0 && !ticketOnly)}`, `Task: ${mission(tickets, gates.length > 0 && !ticketOnly)}`),
    ...(input.base ? [L(`Alle Pfade sind relativ zum Projektstamm \`${input.base.name}/\`; gewählter Ordner: \`${input.base.chosen}/\`. Liegt dein Arbeitsordner dort, liegt der Projektstamm darüber.`, `All paths are relative to the project root \`${input.base.name}/\`; chosen folder: \`${input.base.chosen}/\`. If your working folder is there, the project root is above it.`)] : []),
    ...(input.reference ? [L('Der Ticketstand steht unten; die Ticketdatei nicht als Ganzes lesen.', 'The ticket state is below; do not read the ticket file as a whole.')] : []),
    ...(omitted.length ? ['', L('Ausgelassen:', 'Omitted:'), ...omitted.map(item => `- ${item.path}: ${item.reason}`)] : []),
    ...(missing.length && !ticketOnly ? ['', L('Fehlend/unbekannt:', 'Missing/unknown:'), ...missing.map(item => `- ${item}`)] : []), ''].join('\n');
  const text = [header, ...sections].join('\n');
  if (text.length > budget) warnings.push(L(`Budget von ${budget} Zeichen überschritten (${text.length}); Pflichtinhalte werden nie gekürzt.`, `Budget of ${budget} characters exceeded (${text.length}); required content is never shortened.`));
  const usage = { budget, mandatory: shares.mandatory, optional: shares.optional, duplicates, droppedForBudget: shares.dropped, overflow: Math.max(0, text.length - budget) };
  return { text, ...(ticketOnly ? { ticketOnly } : {}), included, omitted, missing, warnings, usage, measurement: { ...measure([text]), files: included.length }, baseline: measure([...Object.values(documents), input.ticket.body]), sourcePaths };
}

/** Sections of level three that several tickets repeat word for word (test and approval lists) appear once. */
export function shareSections(body: string): { readonly text: string; readonly shared: number } {
  // Ticket blocks as combineTickets writes them: "### ID: title".
  const tickets = body.split(/^(?=### [A-Za-z][A-Za-z0-9]*-\d+: )/m).filter(Boolean);
  const parsed = tickets.map(ticket => ticket.split(/^(?=### (?![A-Za-z][A-Za-z0-9]*-\d+: ))/m));
  const key = (section: string) => section.replace(/\n-{3,}\s*$/, '').trim();
  const owners = new Map<string, number>();
  parsed.forEach(sections => new Set(sections.slice(1).map(key)).forEach(section => owners.set(section, (owners.get(section) ?? 0) + 1)));
  // Only what every ticket has word for word can be said once without changing its meaning.
  const common = [...owners].filter(([section, count]) => count === tickets.length && section.includes('\n')).map(([section]) => section);
  if (tickets.length < 2 || !common.length) return { text: body, shared: 0 };
  const rest = parsed.map(sections => [sections[0], ...sections.slice(1).filter(section => !common.includes(key(section)))].join('').trimEnd());
  return { shared: common.length * (tickets.length - 1),
    text: [...rest, L(`### Für jedes dieser Tickets gleich (je Ticket einzeln erfüllen und nachweisen)\n\n${common.map(section => section.replace(/^### /, '#### ')).join('\n\n')}`, `### The same for each of these tickets (fulfil and prove per ticket)\n\n${common.map(section => section.replace(/^### /, '#### ')).join('\n\n')}`)].join('\n\n') };
}

export function describeContext(value: ContextPackage): readonly string[] {
  const { usage } = value;
  const part = (item: Share) => L(`${item.files} Dateien, ${item.characters} Zeichen`, `${item.files} files, ${item.characters} characters`);
  if (!usage.mandatory.files && !usage.optional.files) return [L(`Paket: ${describeMeasurement(value.measurement)}`, `Package: ${describeMeasurement(value.measurement)}`),
    L(`${value.included.length} Projektdokumente werden als Lesehinweis genannt, nicht kopiert.`, `${value.included.length} project documents are named for reading, not copied.`),
    L('Tatsächlicher Tokenverbrauch: unbekannt (wird nicht gemessen).', 'Actual token usage: unknown (not measured).')];
  return [L(`Paket: ${describeMeasurement(value.measurement)}`, `Package: ${describeMeasurement(value.measurement)}`),
    L(`Pflichtregeln (nie gekürzt): ${part(usage.mandatory)}`, `Required rules (never shortened): ${part(usage.mandatory)}`),
    L(`Optionale Quellen: ${part(usage.optional)}`, `Optional sources: ${part(usage.optional)}`),
    L(`Doppelte Inhalte übersprungen: ${usage.duplicates}`, `Duplicate content skipped: ${usage.duplicates}`),
    L(`Wegen Budget ausgelassen: ${part(usage.droppedForBudget)}`, `Omitted because of the budget: ${part(usage.droppedForBudget)}`),
    L(`Budget: ${usage.budget} Zeichen, ${usage.overflow ? `überschritten um ${usage.overflow}` : 'eingehalten'}`, `Budget: ${usage.budget} characters, ${usage.overflow ? `exceeded by ${usage.overflow}` : 'kept'}`),
    L('Tatsächlicher Tokenverbrauch: unbekannt (wird nicht gemessen).', 'Actual token usage: unknown (not measured).'),
    L(`Zum Vergleich alle Dokumente: ${describeMeasurement(value.baseline)} – keine nachgewiesene Einsparung.`, `All documents for comparison: ${describeMeasurement(value.baseline)} – no proven saving.`)];
}
