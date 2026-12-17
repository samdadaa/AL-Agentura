import * as vscode from 'vscode';
import { Confirmation, ConfirmedObject, isBaseObject, linkingEvents, namedObject, plain, standardObject, StandardObject, SymbolHit, symbolHits, Wanted } from '../core/context/standard';
import { L } from '../core/locale';

/**
 * The only place that talks to the Microsoft AL extension about standard symbols. It uses the extension's
 * public language model tool through `vscode.lm.invokeTool`; no own server, nothing written to disk.
 */
const TOOL = 'al_symbolsearch', EXTENSION = 'ms-dynamics-smb.al';
export const SYMBOL_LIMITS = { wait: 8000, keep: 10 * 60 * 1000, entries: 40, objects: 8 };
/** `lm.invokeTool` is newer than the oldest supported VS Code, hence declared and detected here. */
interface ToolApi {
  readonly tools: readonly { readonly name: string }[];
  invokeTool(name: string, options: { input: object; toolInvocationToken: undefined }, token: vscode.CancellationToken): Thenable<{ readonly content: readonly unknown[] }>;
}
const api = (): ToolApi | undefined => {
  const value = (vscode as unknown as { lm?: Partial<ToolApi> }).lm;
  return typeof value?.invokeTool === 'function' ? value as ToolApi : undefined;
};
/** Successful, non-empty answers only, so that downloading symbols helps at once. Oldest dropped first. */
const known = new Map<string, { readonly at: number; readonly result: Promise<readonly SymbolHit[] | undefined> }>();
export const cachedQueries = (): number => known.size;

async function ask(tools: ToolApi, query: string, filters: object): Promise<readonly SymbolHit[] | undefined> {
  const cancel = new vscode.CancellationTokenSource();
  // The first question makes the server index the symbols; it may finish long after the hand-over.
  const timer = setTimeout(() => cancel.cancel(), 60_000);
  try {
    const answer = await tools.invokeTool(TOOL, { input: { query, filters: { ...filters, source: 'workspace' } }, toolInvocationToken: undefined }, cancel.token);
    return symbolHits(answer.content.map(part => (part as { value?: unknown }).value).filter(value => typeof value === 'string').join(''));
  } catch { return undefined; }
  finally { clearTimeout(timer); cancel.dispose(); }
}

function search(tools: ToolApi, project: string, query: string, filters: object): Promise<readonly SymbolHit[] | undefined> {
  const key = JSON.stringify([project, query, filters]);
  const cached = known.get(key);
  if (cached && Date.now() - cached.at < SYMBOL_LIMITS.keep) return cached.result;
  const result = ask(tools, query, filters);
  known.delete(key);
  known.set(key, { at: Date.now(), result });
  while (known.size > SYMBOL_LIMITS.entries) known.delete(known.keys().next().value as string);
  void result.then(hits => { if (!hits?.length && known.get(key)?.result === result) known.delete(key); });
  return result;
}

/** The AL language service loads a project only when its folder (with app.json) is a workspace folder. */
function loadable(apps: readonly vscode.Uri[]): boolean {
  const open = new Set((vscode.workspace.workspaceFolders ?? []).map(folder => folder.uri.toString().replace(/\/$/, '')));
  return apps.some(app => open.has(app.toString().replace(/\/$/, '')));
}

/**
 * Confirms guessed Base Application objects. Never throws and never waits longer than the limit: what is
 * not there in time stays unconfirmed, keeps loading and is there at the next hand-over.
 */
export async function confirmStandardObjects(apps: readonly vscode.Uri[], project: string, names: readonly string[],
  mentioned: readonly string[] = []): Promise<Confirmation> {
  // What the ticket names itself comes first and replaces the same guessed object.
  const named = mentioned.map(namedObject);
  const wanted: Wanted[] = [...named, ...names.filter(name => !named.some(item => plain(item.name) === plain(name))).map(standardObject)]
    .slice(0, SYMBOL_LIMITS.objects);
  if (!wanted.length) return { objects: [] };
  const none = (unavailable: string): Confirmation => ({ objects: [], unavailable });
  const extension = vscode.extensions.getExtension(EXTENSION);
  if (!extension) return none(L('die AL-Extension ist nicht installiert', 'the AL extension is not installed'));
  if (!loadable(apps)) return none(L('kein Ordner mit app.json ist als Workspace-Ordner geöffnet', 'no folder with app.json is open as a workspace folder'));
  const objects: ConfirmedObject[] = [];
  let answered = false, broken = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>(resolve => { timer = setTimeout(resolve, SYMBOL_LIMITS.wait); });
  const work = async (): Promise<string | undefined> => {
    if (!extension.isActive) await extension.activate();
    const tools = api();
    if (!tools?.tools.some(tool => tool.name === TOOL)) return L('diese VS-Code- oder AL-Version bietet die Symbolsuche nicht an', 'this VS Code or AL version does not offer symbol search');
    for (const item of wanted) {
      const kinds = item.kinds.map(kind => `${kind[0].toUpperCase()}${kind.slice(1)}`);
      let hit: SymbolHit | undefined;
      // Object names are often written without the blanks of the business term.
      for (const query of new Set(item.from ? [item.name, item.name.replace(/\s+/g, '')] : [item.name])) {
        const hits = await search(tools, project, query, { kinds, limit: 200 });
        if (!hits) { broken = true; continue; }
        hit = hits.find(found => isBaseObject(found, item));
        if (hit) break;
      }
      if (!hit) continue;
      const kind = hit.kind.toLowerCase() as StandardObject['kind'];
      const others = wanted.filter(other => other.kinds.includes('table') && plain(other.name) !== plain(item.name));
      const found: SymbolHit[] = [];
      if (kind === 'table') for (const other of others)
        found.push(...await search(tools, project, other.name, { objectName: hit.name, memberKinds: ['Method'], limit: 200 }) ?? []);
      objects.push({ name: hit.name, kind, ...(item.from ? { from: item.from } : {}), events: linkingEvents(found, others.map(other => other.name)) });
    }
    return undefined;
  };
  let problem: string | undefined;
  await Promise.race([work().then(value => { problem = value; answered = true; }, () => { broken = true; answered = true; }), limit]);
  clearTimeout(timer);
  const result = [...objects];
  if (problem) return none(problem);
  if (!answered) return { objects: result, unavailable: L('der AL-Sprachdienst war noch nicht fertig', 'the AL language service was not ready yet') };
  if (result.length === wanted.length) return { objects: result };
  return { objects: result, unavailable: broken ? L('die Antwort des AL-Sprachdienstes war nicht verwendbar', 'the answer of the AL language service was not usable') : result.length ? L('kein Objekt dieses Namens', 'no object of that name') : L('nicht in den Symbolen gefunden (Symbole geladen?)', 'not found in the symbols (symbols downloaded?)') };
}

/** Lets the running AL extension index its symbols while the user still selects tickets. */
export function warmSymbols(apps: readonly vscode.Uri[], project: string): void {
  const tools = api();
  if (!vscode.extensions.getExtension(EXTENSION)?.isActive || !loadable(apps) || !tools?.tools.some(tool => tool.name === TOOL)) return;
  void search(tools, project, 'Item', { kinds: ['Table'], limit: 200 });
}
