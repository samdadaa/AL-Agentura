import { ArchitectureSpec } from '../architecture/spec';
import { moduleDocPath } from '../architecture/documents';
import { moduleFolder } from '../architecture/planner';
import { describeMeasurement, Measurement, measure } from './measure';
import { ProjectIndex } from '../intelligence/index';
import { Gate, gatesFor } from '../quality/gates';
import { AL_STANDARD_PATH, guidelinePath, guidelineSelection } from '../guidelines';
import { allowsPackage, broadReading } from './conflicts';
import { ConfirmedObject, namedObject, plain } from './standard';
import { folderMap, MAX_RELEVANT, RelatedFile, relevantObjects } from './relevance';
import { carriesNothing } from './documents';
import { compactTicket, dependencyNames, openContradictions, standardObjects, subjectText } from './focus';
import { isFinished, mission, ticketStatus } from './status';
import { Ticket } from './ticket';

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
  readonly harness?: { readonly gates: readonly Gate[]; readonly adaptive: boolean; readonly folder?: string };
  /** Set when the chosen folder lies below the project root: all paths are relative to that root. */
  readonly base?: { readonly name: string; readonly chosen: string };
  /** Rules of other levels that apply in addition: above the root or next to the chosen app. */
  readonly inherited?: { readonly required: readonly string[]; readonly optional: readonly string[] };
  /** Guessed standard objects that the symbols confirmed. */
  readonly confirmed?: readonly ConfirmedObject[];
  /** Why guessed standard objects could not be checked. */
  readonly unconfirmedBecause?: string;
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
const UI_WORDS = /\bui\b|\bux\b|oberfläche|dashboard|cockpit|control ?add-?in|bridge|javascript|\bjs\b|\bcss\b|dialog|filter|drill-?down|diagramm|theme/i;
const SECRET = /-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:password|client[-_]?secret|api[-_]?key|access[-_]?token)["']?\s*[:=]\s*["'][^"'$<{\s]{8,}["']/i;
const MAX_PATHS = 100;

/**
 * The harness decides which gates apply. A runner that judges the real changes gets the instruction to do
 * so; an older one runs everything, so nothing may be left out here.
 */
function gateLines(gates: readonly Gate[], harness: boolean, adaptive: boolean, ui: boolean, folder: string | undefined, finished: boolean): string[] {
  const manual = gates.filter(gate => gate.type === 'manual');
  const listed = adaptive && !ui ? manual.filter(gate => !gate.appliesTo) : manual;
  const automatic = gates.filter(gate => gate.type !== 'manual').map(gate => gate.id);
  return [
    ...(folder === undefined ? [] : [`- Das Harness liegt ${folder ? `in \`${folder}/\`` : 'im Projektstamm'}; Befehle dort ausführen.`]),
    ...(finished ? ['- Erneut ausführen nur, wenn du etwas änderst oder ein Nachweis fehlt oder veraltet ist.'] : []),
    ...(adaptive ? ['- Vor der ersten Änderung `git rev-parse HEAD` merken. Prüfen mit `node harness/run.mjs --evidence --since <dieser Commit>`; das Harness wertet anhand der echten Änderungen aus, was gilt (`not_applicable` zählt nicht als bestanden).']
      : harness ? [`- \`node harness/run.mjs --evidence\` ist maßgeblich und führt die Pflichtgates aus (${automatic.length} automatisch).`]
        : [`- Pflichtgates: ${automatic.join(', ')}.`]),
    ...(listed.length ? [`- Manuell Pflicht: ${listed.map(gate => gate.id).join(', ')}.`] : []),
    ...(listed.length < manual.length ? ['- Weitere manuelle Prüfungen nur, wenn das Harness sie nach der Änderung verlangt.'] : []),
    '- Nicht Ausgeführtes als offen melden, nie als bestanden.'
  ];
}

function readingNote(agents: string | undefined, broad: readonly string[]): string[] {
  if (broad.length) return [`AGENTS.md verlangt zusätzlich vor jeder Änderung: ${broad.join(', ')}. Diese Projektregel gilt weiterhin.`];
  return [agents !== undefined && allowsPackage(agents) ? 'Diese Auswahl ersetzt laut AGENTS.md die allgemeine Pflichtlektüre.'
    : 'Weitere Projektdokumente nur bei konkretem Anlass öffnen; verbindliche Regeln aus AGENTS.md gelten weiter.',
    'Weitere Themenregeln nennt die Tabelle in AL_STANDARD.md, falls die Arbeit sie doch berührt.'];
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
    if (!spec && !found) missing.push(`Modul ${key}`);
    return { key, spec, folder: spec ? moduleFolder(input.spec!, spec) : found?.path };
  });
  const dependencies = [...new Set(selected.flatMap(item => item.spec?.dependsOn ?? []))]
    .map(key => input.spec!.modules.find(module => module.id === key)!).filter(module => !selected.some(item => item.spec?.id === module.id));

  // Chosen by what the ticket asks for, not by the checklist every ticket carries.
  const subject = subjectText(input.ticket.title, input.ticket.body);
  const addInUi = index.addIns.length > 0 && (UI_WORDS.test(subject) ||
    selected.some(item => item.folder && index.addIns.some(addIn => addIn.file.startsWith(`${item.folder}/`))));

  const embed = (path: string, mandatory: boolean) => {
    const content = documents[path];
    if (content === undefined) { missing.push(path); if (mandatory) warnings.push(`Pflichtquelle fehlt: ${path}`); return; }
    if (input.reference) {
      if (input.reference.loaded.includes(path)) return;
      if (seenContent.has(content)) { duplicates++; return; }
      seenContent.add(content); included.push(path);
      (mandatory ? required : optionalRefs).push(path);
      return;
    }
    if (seenContent.has(content)) { duplicates++; omitted.push({ path, reason: 'Inhaltsgleich bereits enthalten.' }); return; }
    if (SECRET.test(content)) { omitted.push({ path, reason: 'Mögliches Geheimnis; nicht übernommen.' }); warnings.push(`Mögliches Geheimnis in ${path}.`); return; }
    if (!mandatory && used + content.length > budget) { count(shares.dropped, content); omitted.push({ path, reason: 'Budget erreicht; bei Bedarf direkt lesen.' }); return; }
    count(mandatory ? shares.mandatory : shares.optional, content);
    seenContent.add(content); used += content.length; included.push(path);
    sections.push(`## Quelle: ${path}${mandatory ? ' (Pflicht)' : ''}\n\n${content.trim()}\n`);
  };

  for (const path of input.inherited?.required.filter(item => item.startsWith('../')) ?? []) embed(path, true);
  embed('AGENTS.md', true);
  for (const path of input.inherited?.required.filter(item => !item.startsWith('../')) ?? []) embed(path, true);
  for (const path of input.inherited?.optional ?? []) embed(path, false);
  // AL rules and project conventions are never traded against the budget.
  const topics = guidelineSelection(subject);
  const conditions = new Map<string, string>();
  embed(AL_STANDARD_PATH, true);
  if (documents[AL_STANDARD_PATH] === undefined) warnings.push('AL-Entwicklungsstandard fehlt: über „Improve Project“ ergänzen.');
  // Without the standard there is no topic table either; the project conventions still count.
  const withStandard = documents[AL_STANDARD_PATH] !== undefined;
  for (const path of ['docs/CONVENTIONS.md', ...(withStandard ? topics.required : [])]) embed(path, true);
  if (topics.required.some(path => path.endsWith('SECURITY.md'))) embed('docs/SECURITY.md', false);
  // Candidates are named with the moment to open them. A test checklist makes the test rules one.
  const testing = guidelinePath('al/TESTING.md');
  const candidates = [...topics.optional, ...(!topics.required.includes(testing) && !topics.optional.some(item => item.path === testing) && /^#{2,}\s*Tests\b/im.test(input.ticket.body)
    ? [{ path: testing, when: 'beim Schreiben von Tests' }] : [])];
  for (const item of withStandard ? candidates : []) {
    if (documents[item.path] === undefined) continue;
    conditions.set(item.path, item.when);
    embed(item.path, false);
  }
  if (addInUi) {
    if (documents[STANDARD_PATH] !== undefined) embed(STANDARD_PATH, true);
    else { missing.push(STANDARD_PATH); warnings.push('ControlAddIn ohne Regelprofil: über „Improve Project“ ergänzen.'); }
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
  for (const path of optional) {
    const content = documents[path];
    // A missing module document of a chosen module is still reported; other absent files are not.
    if (content === undefined) { if (path.startsWith('docs/modules/')) embed(path, false); continue; }
    if (!carriesNothing(path, content, input.spec)) embed(path, false);
  }

  const broad = input.reference ? broadReading(documents['AGENTS.md'] ?? '') : [];
  if (broad.length) warnings.push(`AGENTS.md verlangt vor jeder Änderung zusätzlich ${broad.join(', ')}. Das Paket kann diese Projektregel nicht verkürzen; „Kontextstand prüfen“ aktualisiert eine unverändert erzeugte AGENTS.md oder zeigt den Vergleich.`);
  if (input.prerequisites?.length) sections.push(['## Abhängigkeiten', '', ...input.prerequisites.map(item => `- ${item.id} ${item.title} (${item.status ?? 'ohne Status'})`), ''].join('\n'));
  if (required.length || optionalRefs.length) sections.unshift(['## Regeln und Dokumente im Projekt', '',
    ...(required.length ? ['Vor der ersten Änderung lesen (Pflicht):', ...required.map(path => `- ${path}`)] : []),
    ...(optionalRefs.length ? ['', 'Nur bei Bedarf lesen:', ...optionalRefs.map(path => `- ${path}${conditions.has(path) ? ` – ${conditions.get(path)}` : ''}`)] : []),
    '', ...readingNote(documents['AGENTS.md'], broad), ...(input.inherited?.required.length ? ['Bei Abweichungen gilt die näher an der App liegende Regel; verbindliche übergeordnete Vorgaben bleiben gültig.'] : []), ''].join('\n'));

  const folders = [...selected.map(item => item.folder), ...dependencies.map(module => moduleFolder(input.spec!, module))].filter(Boolean) as string[];
  const inScope = (file: string) => !folders.length || folders.some(folder => file.startsWith(`${folder}/`));
  const all = [...new Set([...index.objects.map(object => object.file), ...index.modules.flatMap(module => module.files)])].filter(inScope).sort();
  // Named modules give the scope; without them only what the ticket text points to is listed.
  const standard = standardObjects(subject);
  const hits = relevantObjects(`${subject}\n${standard.join('\n')}`, index.objects.filter(object => inScope(object.file)),
    folders.length ? MAX_PATHS : MAX_RELEVANT * Math.min(3, input.ticket.ids?.length ?? 1));
  const confirmed = input.confirmed ?? [];
  const named = dependencyNames(input.ticket.body);
  const unmatched = named.filter(name => !confirmed.some(item => item.from === name));
  const guessed = standard.filter(name => !confirmed.some(item => plain(item.name) === plain(name)) && !named.some(item => plain(namedObject(item).name) === plain(name)));
  const listed = folders.length ? all : [...new Set(hits.map(object => object.file))];
  if (listed.length > MAX_PATHS) omitted.push({ path: `${listed.length - MAX_PATHS} weitere Quelldateien`, reason: 'Liste auf 100 Pfade begrenzt.' });
  const sourcePaths = listed.slice(0, MAX_PATHS);
  const words = selected.map(item => item.folder?.split('/').at(-1)?.toLowerCase()).filter(Boolean) as string[];
  const covered = sourcePaths.map(file => file.slice(file.lastIndexOf('/') + 1).split('.')[0].toLowerCase());
  const tests = index.tests.filter(file => words.length ? words.some(word => file.toLowerCase().includes(word))
    : covered.some(name => file.toLowerCase().includes(name))).slice(0, 20);
  // The project's own configuration is authoritative; the specification only stands in for a missing one.
  const gates = (input.harness?.gates ?? (input.spec ? gatesFor(input.spec).gates : [])).filter(gate => gate.required);
  // Only findings about files in scope (or app-wide ones) belong to this ticket.
  const issues = index.issues.filter(issue => !issue.path || sourcePaths.includes(issue.path) || /(^|\/)app\.json$/.test(issue.path)).slice(0, 20);
  if (issues.length) sections.push(['## Bekannte Hinweise aus der Analyse', '', ...issues.map(issue => `- ${issue.path || '.'}: ${issue.message.replace(/ \(auch ([^)]+)\)/, (match, other: string) => (sourcePaths.includes(other) ? match : ' (auch außerhalb des Ticket-Umfangs)'))}`), ''].join('\n'));
  // Each file once, with the objects it declares.
  const entry = (file: string) => {
    const objects = index.objects.filter(object => object.file === file)
      .map(object => `${object.type} ${object.id ?? ''} "${object.name}"${object.extends ? ` erweitert "${object.extends}"` : ''}`.replace('  ', ' '));
    return objects.length ? `- ${file} (${objects.join('; ')})` : `- ${file}`;
  };
  const scripts = [...new Set(index.addIns.flatMap(addIn => addIn.resources.filter(item => item.exists && /\.js$/i.test(item.path))
    .map(item => { const app = index.objects.find(object => object.file === addIn.file)?.app; return app ? `${app}/${item.path}` : item.path; })))].slice(0, 20);
  const related = (input.related ?? []).filter(item => !sourcePaths.includes(item.file));
  // A folder overview only helps in a large project where nothing pointed anywhere.
  const map = folders.length || sourcePaths.length || all.length <= 20 ? [] : folderMap(all, 6);
  const open = openContradictions(input.ticket.body, index.objects, index.complete);
  if (open.length) sections.push(['## Vor dem Start klären', '', ...open.map(text => `- ${text}`), ''].join('\n'));
  sections.push([folders.length ? '## Gezielt lesen (Pfade, Inhalt nicht kopiert)' : '## Einstiegspunkte (aus dem Tickettext; Inhalt nicht kopiert)', '',
    ...(folders.length ? [] : ['Unvollständig: Von hier aus auch Aufrufer, verwendete Objekte, Oberfläche und Tests prüfen, auch in anderen Ordnern.', '']),
    ...(sourcePaths.length ? sourcePaths.map(entry) : [folders.length ? '- Keine Quelldateien zugeordnet.' : '- Kein vorhandenes Objekt im Projekt passt zum Ticket.']),
    ...(unmatched.length ? ['', `Im Ticket als Abhängigkeit genannt, keinem Symbol zugeordnet${input.unconfirmedBecause ? ` (${input.unconfirmedBecause})` : ''}: ${unmatched.join(', ')}.`] : []),
    ...(confirmed.length ? ['', '### In den Symbolen bestätigt', ...confirmed.flatMap(item => [`- ${item.kind} "${item.name}" (Base Application)${item.from && item.from !== item.name ? ` – im Ticket „${item.from}“` : ''}`,
      ...item.events.map(event => `  - Event ${event}`)])] : []),
    ...(guessed.length ? ['', `Aus den Ticketbegriffen abgeleitet, nicht bestätigt${input.unconfirmedBecause ? ` (${input.unconfirmedBecause})` : ''}: ${guessed.join(', ')}.`] : []),
    ...(related.length ? ['', '### Verwendet Einstiegsobjekte (laut AL-Sprachdienst)', ...related.map(item => `- ${item.file} (nutzt ${item.uses.map(name => `"${name}"`).join(', ')})`)] : []),
    ...(addInUi && scripts.length ? ['', '### Oberfläche (ControlAddIn-Skripte)', ...scripts.map(path => `- ${path}`)] : []),
    ...(map.length ? ['', '### AL-Ordner (Anzahl Dateien)', ...map.map(line => `- ${line}`)] : []),
    ...(tests.length ? ['', '### Tests', ...tests.map(path => `- ${path}`)] : []),
    ''].join('\n'));
  // "### ID: title" blocks carry one status each when several tickets were chosen.
  const statuses = many ? input.ticket.body.split(/^(?=### [A-Za-z][A-Za-z0-9]*-\d+: )/m).filter(Boolean).map(ticketStatus) : [ticketStatus(input.ticket.body)];
  const tickets = (input.ticket.ids ?? [input.ticket.id]).map((id, position) => ({ id, ...(statuses[position] ? { status: statuses[position] } : {}) }));
  const finished = tickets.every(ticket => isFinished(ticket.status));
  const harness = !!input.harness || !!input.spec?.features.includes('harness');
  if (gates.length) sections.push(['## Prüfungen', '', ...gateLines(gates, harness, !!input.harness?.adaptive, addInUi, input.base ? input.harness?.folder : undefined, finished), ''].join('\n'));
  else sections.push(['## Prüfungen', '', '- Kein anwendbares Harness gefunden: keine Gate-Befehle erfinden. Build und Tests so weit ausführen, wie das Projekt es vorsieht, und Offenes benennen.', ''].join('\n'));

  const header = ['# Kontextpaket', '',
    `Auftrag: ${mission(tickets, gates.length > 0)}`,
    ...(input.base ? [`Alle Pfade sind relativ zum Projektstamm \`${input.base.name}/\`; gewählter Ordner: \`${input.base.chosen}/\`. Liegt dein Arbeitsordner dort, liegt der Projektstamm darüber.`] : []),
    ...(input.reference ? ['Der Ticketstand steht unten; die Ticketdatei nicht als Ganzes lesen.'] : []),
    ...(omitted.length ? ['', 'Ausgelassen:', ...omitted.map(item => `- ${item.path}: ${item.reason}`)] : []),
    ...(missing.length ? ['', 'Fehlend/unbekannt:', ...missing.map(item => `- ${item}`)] : []), ''].join('\n');
  const text = [header, ...sections].join('\n');
  if (text.length > budget) warnings.push(`Budget von ${budget} Zeichen überschritten (${text.length}); Pflichtinhalte werden nie gekürzt.`);
  const usage = { budget, mandatory: shares.mandatory, optional: shares.optional, duplicates, droppedForBudget: shares.dropped, overflow: Math.max(0, text.length - budget) };
  return { text, included, omitted, missing, warnings, usage, measurement: { ...measure([text]), files: included.length }, baseline: measure([...Object.values(documents), input.ticket.body]), sourcePaths };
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
    text: [...rest, `### Für jedes dieser Tickets gleich (je Ticket einzeln erfüllen und nachweisen)\n\n${common.map(section => section.replace(/^### /, '#### ')).join('\n\n')}`].join('\n\n') };
}

export function describeContext(value: ContextPackage): readonly string[] {
  const { usage } = value;
  const part = (item: Share) => `${item.files} Dateien, ${item.characters} Zeichen`;
  if (!usage.mandatory.files && !usage.optional.files) return [`Paket: ${describeMeasurement(value.measurement)}`,
    `${value.included.length} Projektdokumente werden als Lesehinweis genannt, nicht kopiert.`,
    'Tatsächlicher Tokenverbrauch: unbekannt (wird nicht gemessen).'];
  return [`Paket: ${describeMeasurement(value.measurement)}`,
    `Pflichtregeln (nie gekürzt): ${part(usage.mandatory)}`,
    `Optionale Quellen: ${part(usage.optional)}`,
    `Doppelte Inhalte übersprungen: ${usage.duplicates}`,
    `Wegen Budget ausgelassen: ${part(usage.droppedForBudget)}`,
    `Budget: ${usage.budget} Zeichen, ${usage.overflow ? `überschritten um ${usage.overflow}` : 'eingehalten'}`,
    'Tatsächlicher Tokenverbrauch: unbekannt (wird nicht gemessen).',
    `Zum Vergleich alle Dokumente: ${describeMeasurement(value.baseline)} – keine nachgewiesene Einsparung.`];
}
