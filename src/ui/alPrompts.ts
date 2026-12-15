import * as vscode from 'vscode';
import { ALConfiguration, proposedApplication, validateALConfiguration } from '../core/alConfiguration';

/** Ask for real AL values; nothing is guessed. Escape on any step returns undefined. */
export async function askAlConfiguration(appName: string, defaults: { from: string; to: string } = { from: '70000', to: '70099' }): Promise<ALConfiguration | undefined> {
  const ask = (title: string, value: string, check: (v: string) => string | undefined) =>
    vscode.window.showInputBox({ title, value, validateInput: check, ignoreFocusOut: true });
  const publisher = await ask('AL Publisher', '', v => v.trim() ? undefined : 'Publisher eingeben.');
  if (publisher === undefined) return undefined;
  const version = await ask('AL App-Version', '1.0.0.0', v => /^\d+\.\d+\.\d+\.\d+$/.test(v) ? undefined : 'Vier Zahlen, z. B. 1.0.0.0');
  if (version === undefined) return undefined;
  const runtime = await ask('AL Runtime (an BC-Version anpassen)', '', v => /^\d+\.\d+$/.test(v) ? undefined : 'Runtime als Major.Minor eingeben.');
  if (runtime === undefined) return undefined;
  const application = await ask('Mindestversion Business Central (application)', proposedApplication(runtime),
    v => /^\d+\.\d+\.\d+\.\d+$/.test(v) ? undefined : 'Vier Zahlen, z. B. 26.0.0.0');
  if (application === undefined) return undefined;
  const target = await vscode.window.showQuickPick([{ label: 'Cloud', description: 'Online und On-Premises (empfohlen)' }, { label: 'OnPrem', description: 'Nur On-Premises (DotNet u. a.)' }],
    { title: 'Zielumgebung (target)', ignoreFocusOut: true });
  if (!target) return undefined;
  const from = await ask('AL Objekt-ID von', defaults.from, v => /^\d+$/.test(v) && Number(v) > 0 ? undefined : 'Positive Objekt-ID eingeben.');
  if (from === undefined) return undefined;
  const to = await ask('AL Objekt-ID bis', defaults.to, v => /^\d+$/.test(v) && Number(v) >= Number(from) ? undefined : 'Ende muss mindestens Start sein.');
  if (to === undefined) return undefined;
  const configuration = { appName, publisher, version, runtime, application, platform: '1.0.0.0', target: target.label as 'Cloud' | 'OnPrem', idFrom: Number(from), idTo: Number(to) };
  try { validateALConfiguration(configuration); }
  catch (error) { await vscode.window.showErrorMessage(`AL Agentura: ${(error as Error).message}`); return undefined; }
  return configuration;
}
