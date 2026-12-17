/** Prerequisites a ticket depends on that are known to be missing before the agent starts. Pure. */
import { L } from '../locale';

export interface AppSymbols {
  readonly folder: string;
  /** Parsed app.json. */
  readonly manifest: { readonly platform?: unknown; readonly application?: unknown; readonly dependencies?: unknown };
  /** File names in .alpackages. */
  readonly packages: readonly string[];
}

export function missingSymbols(app: AppSymbols, ownIds: readonly string[] = []): string[] {
  const present = app.packages.map(name => name.toLowerCase()).filter(name => name.endsWith('.app'));
  const listed = Array.isArray(app.manifest.dependencies) ? app.manifest.dependencies as readonly { readonly id?: string; readonly appId?: string; readonly publisher?: string; readonly name?: string }[] : [];
  const own = new Set(ownIds.map(id => id.toLowerCase()));
  const wanted: [string, string][] = [...(app.manifest.platform ? [['Microsoft', 'System'] as [string, string]] : []),
    ...(app.manifest.application ? [['Microsoft', 'Application'] as [string, string]] : []),
    ...listed.filter(item => !own.has(String(item.id ?? item.appId ?? '').toLowerCase())).map(item => [String(item.publisher), String(item.name)] as [string, string])];
  return wanted.filter(([publisher, name]) => {
    const prefix = `${publisher}_${name}_`.toLowerCase();
    return !present.some(file => file.startsWith(prefix) && /^\d/.test(file.slice(prefix.length)));
  }).map(([publisher, name]) => `${publisher} ${name}`);
}

const TESTS = /test-?app|test-?codeunit|regressionstest|regression test|automatisierte[n]? (regressions)?tests|automated tests/i;

export interface GapFacts {
  readonly documentationOnly: boolean;
  /** Per app, e.g. "Microsoft System". */
  readonly symbols: readonly string[];
  readonly hasTests: boolean;
  /** Ticket text without standard checklists. */
  readonly subject: string;
}

export function prerequisiteGaps(facts: GapFacts): string[] {
  if (facts.documentationOnly) return [];
  return [
    ...(facts.symbols.length ? [L(`AL-Symbole fehlen in .alpackages (${facts.symbols.join(', ')}): Kompilieren und Analyzer sind blockiert.`, `AL symbols are missing in .alpackages (${facts.symbols.join(', ')}): compiling and analyzers are blocked.`)] : []),
    ...(TESTS.test(facts.subject) && !facts.hasTests ? [L('Das Ticket verlangt automatisierte Tests, aber im Projekt gibt es keine Test-App und keine AL-Tests. Keine Test-App ungefragt anlegen.', 'The ticket asks for automated tests, but the project has no test app and no AL tests. Do not create a test app unasked.')] : [])
  ];
}
