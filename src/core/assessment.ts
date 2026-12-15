/** Compares what a project has with what it needs. Every finding names the observed reason. */
import { ArchitectureSpec, Feature } from './architecture/spec';
import { DocumentUpdate } from './context/update';
import { AL_STANDARD_PATH } from './guidelines';
import { ProjectIndex } from './intelligence/index';
import { DoctorFacts } from './readiness';

export interface Finding {
  readonly id: string;
  readonly title: string;
  readonly reason: string;
  /** 'improve' is solved by the additive plan; the others need their own step. */
  readonly remedy: 'improve' | 'drift' | 'readiness' | 'manual';
  /** Capability that must be selected for 'improve' to solve it. */
  readonly feature?: Feature;
}

export interface AssessmentInput {
  readonly spec: ArchitectureSpec;
  readonly index: ProjectIndex;
  /** All files of the project, relative. */
  readonly files: readonly string[];
  readonly documents?: readonly DocumentUpdate[];
  readonly doctor?: DoctorFacts;
  readonly alInstalled: boolean;
}

export function assessProject(input: AssessmentInput): readonly Finding[] {
  const { spec, index, doctor } = input;
  const files = new Set(input.files);
  const findings: Finding[] = [];
  const add = (id: string, title: string, reason: string, remedy: Finding['remedy'], feature?: Feature) =>
    findings.push({ id, title, reason, remedy, ...(feature ? { feature } : {}) });
  const has = (path: string) => files.has(path);

  if (!has(AL_STANDARD_PATH)) add('guidelines', 'AL-Entwicklungsregeln fehlen', `${AL_STANDARD_PATH} ist nicht vorhanden.`, 'improve');
  if (!has('AGENTS.md')) add('agents', 'Agent-Anleitung fehlt', 'Keine AGENTS.md im Projektstamm.', 'improve');
  else if (input.documents?.some(item => item.action === 'append')) add('agents-link', 'AGENTS.md führt nicht zu den AL-Regeln', 'Kein Verweis auf AL_STANDARD.md.', 'drift');
  const stale = input.documents?.filter(item => item.action === 'replace') ?? [];
  if (stale.length) add('stale', 'Agent-Kontext veraltet', `${stale.length} erzeugte Datei(en) passen nicht mehr zum Projektstand.`, 'drift');

  const roots = [...new Set([...index.apps.map(app => app.path), ...spec.apps.filter(app => app.role === 'app').map(app => app.path)])];
  const withoutAnalyzers = roots.filter(root => !has(root ? `${root}/.vscode/settings.json` : '.vscode/settings.json'));
  if (withoutAnalyzers.length) add('analyzers', 'Analyzer nicht konfiguriert', `Keine .vscode/settings.json in: ${withoutAnalyzers.map(root => root || 'Projektstamm').join(', ')}.`, 'improve');

  if ((index.addIns.length || spec.features.includes('controladdin')) && !has('docs/engineering/CONTROLADDIN_STANDARD.md'))
    add('ca-standard', 'ControlAddIn-Standard fehlt', index.addIns.length ? `ControlAddIn gefunden (${index.addIns.map(item => item.name).join(', ')}), Regeln nicht vorhanden.` : 'ControlAddIn ist festgelegt, Regeln sind nicht vorhanden.', 'improve', 'controladdin');
  if (!index.harness.length) add('harness', 'Keine Quality Gates', 'Kein harness/-Ordner: Build und Analyzer werden nicht reproduzierbar nachgewiesen.', 'improve', 'harness');
  if (!index.tests.length) add('tests', 'Keine AL-Tests', 'Weder Testcodeunits noch ein Testordner gefunden.', 'improve', 'test-app');

  for (const app of doctor?.apps ?? []) {
    if (app.appJson !== 'ok') add(`app-json:${app.path}`, 'AL-Konfiguration unvollständig', `${app.path || 'Projektstamm'}: app.json ${app.appJson === 'missing' ? 'fehlt' : 'ist unvollständig oder ungültig'}.`, 'readiness');
    else if (app.missingSymbols.length) add(`symbols:${app.path}`, 'Symbole fehlen', `${app.path || 'Projektstamm'}: ${app.missingSymbols.join(', ')}.`, 'readiness');
  }
  if (!input.alInstalled) add('al-language', 'AL Language fehlt', 'Ohne die Microsoft-Erweiterung sind Kompilierung und Symbole nicht möglich.', 'readiness');

  const known = new Set(spec.modules.map(module => module.name));
  const unlisted = index.modules.filter(module => !known.has(module.name)).map(module => module.name);
  if (spec.modules.length && unlisted.length) add('modules', 'Module fehlen in der Spezifikation', unlisted.join(', '), 'manual');
  const duplicates = index.issues.filter(issue => /Doppelte/.test(issue.message));
  if (duplicates.length) add('duplicates', 'Doppelte Objekt-IDs oder -Namen', duplicates.map(issue => `${issue.path}: ${issue.message}`).join(' '), 'manual');
  return findings;
}
