/** Compares what a project has with what it needs. Every finding names the observed reason. */
import { ArchitectureSpec, Feature } from './architecture/spec';
import { DocumentUpdate } from './context/update';
import { AL_STANDARD_PATH } from './guidelines';
import { ProjectIndex } from './intelligence/index';
import { DoctorFacts } from './readiness';
import { L } from './locale';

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

  if (!has(AL_STANDARD_PATH)) add('guidelines', L('AL-Entwicklungsregeln fehlen', 'AL development rules missing'), L(`${AL_STANDARD_PATH} ist nicht vorhanden.`, `${AL_STANDARD_PATH} does not exist.`), 'improve');
  if (!has('AGENTS.md')) add('agents', L('Agent-Anleitung fehlt', 'Agent instructions missing'), L('Keine AGENTS.md im Projektstamm.', 'No AGENTS.md in the project root.'), 'improve');
  else if (input.documents?.some(item => item.action === 'append')) add('agents-link', L('AGENTS.md führt nicht zu den AL-Regeln', 'AGENTS.md does not lead to the AL rules'), L('Kein Verweis auf AL_STANDARD.md.', 'No reference to AL_STANDARD.md.'), 'drift');
  const stale = input.documents?.filter(item => item.action === 'replace') ?? [];
  if (stale.length) add('stale', L('Agent-Kontext veraltet', 'Agent context outdated'), L(`${stale.length} erzeugte Datei(en) passen nicht mehr zum Projektstand.`, `${stale.length} generated file(s) no longer match the project.`), 'drift');

  const roots = [...new Set([...index.apps.map(app => app.path), ...spec.apps.filter(app => app.role === 'app').map(app => app.path)])];
  const withoutAnalyzers = roots.filter(root => !has(root ? `${root}/.vscode/settings.json` : '.vscode/settings.json'));
  if (withoutAnalyzers.length) add('analyzers', L('Analyzer nicht konfiguriert', 'Analyzers not configured'), L(`Keine .vscode/settings.json in: ${withoutAnalyzers.map(root => root || 'Projektstamm').join(', ')}.`, `No .vscode/settings.json in: ${withoutAnalyzers.map(root => root || 'project root').join(', ')}.`), 'improve');

  if ((index.addIns.length || spec.features.includes('controladdin')) && !has('docs/engineering/CONTROLADDIN_STANDARD.md'))
    add('ca-standard', L('ControlAddIn-Standard fehlt', 'ControlAddIn standard missing'), index.addIns.length ? L(`ControlAddIn gefunden (${index.addIns.map(item => item.name).join(', ')}), Regeln nicht vorhanden.`, `ControlAddIn found (${index.addIns.map(item => item.name).join(', ')}), no rules present.`) : L('ControlAddIn ist festgelegt, Regeln sind nicht vorhanden.', 'ControlAddIn is defined, rules are not present.'), 'improve', 'controladdin');
  if (!index.harness.length) add('harness', L('Keine Quality Gates', 'No quality gates'), L('Kein harness/-Ordner: Build und Analyzer werden nicht reproduzierbar nachgewiesen.', 'No harness/ folder: build and analyzers are not proven reproducibly.'), 'improve', 'harness');
  if (!index.tests.length) add('tests', L('Keine AL-Tests', 'No AL tests'), L('Weder Testcodeunits noch ein Testordner gefunden.', 'Neither test codeunits nor a test folder found.'), 'improve', 'test-app');

  for (const app of doctor?.apps ?? []) {
    if (app.appJson !== 'ok') add(`app-json:${app.path}`, L('AL-Konfiguration unvollständig', 'AL configuration incomplete'), L(`${app.path || 'Projektstamm'}: app.json ${app.appJson === 'missing' ? 'fehlt' : 'ist unvollständig oder ungültig'}.`, `${app.path || 'project root'}: app.json ${app.appJson === 'missing' ? 'is missing' : 'is incomplete or invalid'}.`), 'readiness');
    else if (app.missingSymbols.length) add(`symbols:${app.path}`, L('Symbole fehlen', 'Symbols missing'), `${app.path || L('Projektstamm', 'project root')}: ${app.missingSymbols.join(', ')}.`, 'readiness');
  }
  if (!input.alInstalled) add('al-language', L('AL Language fehlt', 'AL Language missing'), L('Ohne die Microsoft-Erweiterung sind Kompilierung und Symbole nicht möglich.', 'Without the Microsoft extension compiling and symbols are not possible.'), 'readiness');

  const known = new Set(spec.modules.map(module => module.name));
  const unlisted = index.modules.filter(module => !known.has(module.name)).map(module => module.name);
  if (spec.modules.length && unlisted.length) add('modules', L('Module fehlen in der Spezifikation', 'Modules missing in the specification'), unlisted.join(', '), 'manual');
  const duplicates = index.issues.filter(issue => /Doppelte/.test(issue.message));
  if (duplicates.length) add('duplicates', L('Doppelte Objekt-IDs oder -Namen', 'Duplicate object IDs or names'), duplicates.map(issue => `${issue.path}: ${issue.message}`).join(' '), 'manual');
  return findings;
}
