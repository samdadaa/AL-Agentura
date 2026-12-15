import * as vscode from 'vscode';
import { mergeUsage, parsePrices, parseUsage, Price, summarizeUsage, TOKEN_FIELDS, UsageRecord } from '../core/finops/usage';
import { ReportSection } from '../core/preview/report';
import { TemplateValidationError } from '../core/templateValidation';
import { Logger } from '../logging/logger';
import { showReport } from '../ui/reportView';
import { readJsonSource } from '../workspace/newProject';
import { NewProjectError } from '../core/newProject';
import { runCommand } from './runCommand';

export const FINOPS_COMMAND = 'alAgentura.finops';
const STORE = 'alAgentura.finops.v1';
interface Stored { readonly persist: boolean; readonly records: readonly UsageRecord[]; readonly prices: readonly Price[]; }

export function usageSections(data: Stored): readonly ReportSection[] {
  const money = (values: Readonly<Record<string, number>>) => Object.entries(values).map(([currency, value]) => `${value.toFixed(4)} ${currency}`).join(' + ') || 'unbekannt';
  const rows = summarizeUsage(data.records, data.prices).map(row => [`${row.provider} / ${row.model}`, row.kind === 'actual' ? 'Verbrauch' : 'Schätzung', String(row.records),
    ...TOKEN_FIELDS.map(field => {
      const value = row.tokens[field];
      return value.known === undefined ? 'unbekannt' : `${value.known}${value.unknown ? ` (+${value.unknown} unbekannt)` : ''}`;
    }),
    money(row.billed), `${money(row.computed)}${row.notPriced ? ` (${row.notPriced} ohne Preis/Werte)` : ''}${row.subscription ? ` (${row.subscription} Abo, nicht tokenbasiert)` : ''}`]);
  return [
    { heading: 'Nutzung', columns: ['Anbieter / Modell', 'Art', 'Sätze', 'Input', 'Output', 'Cache lesen', 'Cache schreiben', 'Abgerechnet', 'Rechnerisch'], rows },
    { heading: 'Quellen und Preise', items: [...new Set(data.records.map(record => `Nutzung: ${record.source}`))].concat(
      [...new Set(data.prices.map(price => `Preisliste vom ${price.asOf} (${price.currency})`))]) },
    { heading: 'Hinweise', items: ['Währungen werden getrennt ausgewiesen.', 'Rechnerische Werte sind keine Abrechnung.',
      data.persist ? 'Daten liegen lokal im Extension-Speicher.' : 'Speicherung deaktiviert: Daten nur bis zum Schließen des Fensters.', 'Keine Datenübertragung, keine Live-Überwachung von Agents.'] }
  ];
}

export function registerFinOpsCommand(state: vscode.Memento, logger: Logger): vscode.Disposable {
  let session: Stored | undefined;
  const load = (): Stored => session ?? state.get<Stored>(STORE) ?? { persist: true, records: [], prices: [] };
  const save = async (data: Stored) => {
    session = data;
    await state.update(STORE, data.persist ? data : { persist: false, records: [], prices: [] });
  };
  return vscode.commands.registerCommand(FINOPS_COMMAND, () => runCommand(logger, async () => {
    const data = load();
    const action = await vscode.window.showQuickPick([
      { label: 'Übersicht anzeigen', id: 'show' }, { label: 'Nutzungsdaten importieren …', id: 'usage', description: 'al-agentura-usage v1 (JSON)' },
      { label: 'Preisliste importieren …', id: 'prices', description: 'al-agentura-prices v1 (JSON)' },
      { label: data.persist ? 'Lokale Speicherung deaktivieren' : 'Lokale Speicherung aktivieren', id: 'persist' },
      { label: 'Gespeicherte Daten löschen', id: 'delete' }
    ], { title: 'AL Agent: FinOps' });
    if (!action) return;
    if (action.id === 'persist') { await save({ ...data, persist: !data.persist }); return; }
    if (action.id === 'delete') {
      if (await vscode.window.showWarningMessage('Alle importierten Nutzungs- und Preisdaten löschen?', { modal: true }, 'Löschen') !== 'Löschen') return;
      await save({ persist: data.persist, records: [], prices: [] });
      return;
    }
    if (action.id !== 'show') {
      const source = (await vscode.window.showOpenDialog({ canSelectMany: false, filters: { JSON: ['json'] }, title: action.label }))?.[0];
      if (!source) return;
      try {
        const text = await readJsonSource(source, 5 * 1024 * 1024);
        if (action.id === 'usage') {
          const merged = mergeUsage(data.records, parseUsage(text));
          await save({ ...data, records: merged.records });
          void vscode.window.showInformationMessage(`AL Agentura: Import übernommen. ${merged.duplicates} Dubletten ignoriert, ${merged.conflicts} widersprüchliche Sätze nicht übernommen.`);
        } else {
          const added = parsePrices(text);
          const key = (price: Price) => `${price.provider}|${price.model}|${price.asOf}|${price.currency}`;
          await save({ ...data, prices: [...data.prices.filter(price => !added.some(item => key(item) === key(price))), ...added] });
        }
      } catch (error: unknown) {
        if (!(error instanceof TemplateValidationError || error instanceof NewProjectError)) throw error;
        void vscode.window.showWarningMessage(`AL Agentura: Import abgelehnt. ${error.message}`);
        return;
      }
    }
    showReport('finops', 'AL Agentura: FinOps', usageSections(load()));
  }, 'FinOps'));
}
