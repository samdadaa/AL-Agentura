import { ActionCard, Cell, Page } from './model';
import { L } from '../locale';

/** Facts about the open workspace, gathered by the host without prompting. */
export interface HomeStatus {
  readonly folder: boolean;
  /** Name of the AL app found (app.json), if any. */
  readonly project?: string;
  /** al-agentura.json present: the structure was completed before. */
  readonly structure: boolean;
  readonly trusted: boolean;
  readonly alInstalled: boolean;
}

/** Card id -> command; the client only ever sends the id. */
export const HOME_COMMANDS: Readonly<Record<string, string>> = {
  complete: 'alAgentura.completeProject', readiness: 'alAgentura.checkReadiness', improve: 'alAgentura.improveProject',
  context: 'alAgentura.createContextPackage', drift: 'alAgentura.checkContextDrift', gates: 'alAgentura.runQualityGates',
  'new-ticket': 'alAgentura.newTicket', tickets: 'alAgentura.manageTickets',
  'open-folder': 'workbench.action.files.openFolder'
};

export type NextStep = 'open-folder' | 'create-project' | 'complete' | 'context';

export function nextStep(status: HomeStatus): NextStep {
  if (!status.folder) return 'open-folder';
  if (!status.project) return 'create-project';
  return status.structure ? 'context' : 'complete';
}

const NEXT: Record<NextStep, { title: string; text: string }> = {
  'open-folder': { title: L('Ordner öffnen', 'Open folder'), text: L('Öffnen Sie den Ordner Ihres AL-Projekts, damit AL Agentura es erkennen kann.', 'Open the folder of your AL project so that AL Agentura can recognise it.') },
  'create-project': { title: L('AL-Projekt anlegen', 'Create AL project'), text: L('Im geöffneten Ordner liegt noch keine app.json. Legen Sie das AL-Projekt zuerst selbst an (z. B. mit „AL: Go!“); danach ergänzt AL Agentura Struktur und Regeln.', 'There is no app.json in the open folder yet. First create the AL project yourself (e.g. with "AL: Go!"); then AL Agentura adds structure and rules.') },
  complete: { title: L('Projekt ergänzen', 'Complete project'), text: L('Das AL-Projekt ist da. Als Nächstes ergänzen Sie Struktur, Agent-Dokumentation und Prüfungen. Bestehende Dateien bleiben unverändert.', 'The AL project is there. Next add structure, agent documentation and checks. Existing files stay unchanged.') },
  context: { title: L('Mit einem Ticket arbeiten', 'Work with a ticket'), text: L('Legen Sie mit „New Ticket“ ein Ticket an und erzeugen Sie dafür ein Kontextpaket für Ihren Agenten.', 'Create a ticket with "New Ticket" and generate a context package for your agent from it.') }
};

export function homePage(status: HomeStatus): Page {
  const step = nextStep(status);
  const needsProject = !status.folder || !status.project;
  const chips: Cell[] = [
    status.project ? { text: L(`AL-Projekt: ${status.project}`, `AL project: ${status.project}`), tone: 'ok' } : { text: status.folder ? L('Kein AL-Projekt', 'No AL project') : L('Kein Ordner geöffnet', 'No folder open'), tone: 'warn' },
    status.structure ? { text: L('Struktur ergänzt', 'Structure added'), tone: 'ok' } : { text: L('Struktur fehlt', 'Structure missing'), tone: 'muted' },
    status.trusted ? { text: L('Vertrauenswürdig', 'Trusted'), tone: 'ok' } : { text: L('Eingeschränkter Modus', 'Restricted mode'), tone: 'warn' }
  ];
  const card = (id: string, icon: ActionCard['icon'], title: string, text: string, extra: Partial<ActionCard> = {}): ActionCard =>
    ({ id, icon, title, text, ...(step === id ? { primary: true, badge: L('Nächster Schritt', 'Next step'), tone: 'info' as const } : {}), ...extra });
  const cards: ActionCard[] = [
    ...(step === 'open-folder' ? [card('open-folder', 'folder', L('Ordner öffnen', 'Open folder'), L('AL-Projektordner auswählen', 'Select the AL project folder'))] : []),
    card('new-ticket', 'file', 'New Ticket', L('Titel und Anforderungen eingeben, fertig', 'Enter title and requirements, done'), status.folder ? {} : { disabled: true, reason: L('Benötigt einen geöffneten Ordner.', 'Needs an open folder.') }),
    card('tickets', 'list', 'Ticket Management', L('Tickets suchen, bearbeiten und Fortschritt sehen', 'Search and edit tickets and see progress'), status.folder ? {} : { disabled: true, reason: L('Benötigt einen geöffneten Ordner.', 'Needs an open folder.') }),
    card('complete', 'project', L('Projekt ergänzen', 'Complete project'), L('Struktur, Regeln und Prüfungen schrittweise zusammenstellen', 'Assemble structure, rules and checks step by step'),
      needsProject ? { disabled: true, reason: L('Benötigt einen geöffneten AL-Projektordner mit app.json.', 'Needs an open AL project folder with app.json.') } : {}),
    card('readiness', 'check', L('Bereitschaft prüfen', 'Check readiness'), L('Was fehlt bis zur Entwicklung?', 'What is missing before development?'), status.folder ? {} : { disabled: true, reason: L('Benötigt einen geöffneten Ordner.', 'Needs an open folder.') }),
    card('improve', 'tools', L('Projekt verbessern', 'Improve project'), L('Fähigkeiten und Module nachrüsten', 'Add capabilities and modules'), needsProject ? { disabled: true, reason: L('Benötigt ein AL-Projekt.', 'Needs an AL project.') } : {}),
    card('context', 'package', L('Kontextpaket', 'Context package'), L('Kontext für ein oder mehrere Tickets erzeugen', 'Generate context for one or more tickets'), needsProject ? { disabled: true, reason: L('Benötigt ein AL-Projekt.', 'Needs an AL project.') } : {}),
    card('drift', 'refresh', L('Kontextstand prüfen', 'Check context state'), L('Ist die Agent-Dokumentation noch aktuell?', 'Is the agent documentation still up to date?'), needsProject ? { disabled: true, reason: L('Benötigt ein AL-Projekt.', 'Needs an AL project.') } : {}),
    card('gates', 'shield', 'Quality Gates', L('Prüfungen des Projekts ausführen', 'Run the checks of the project'),
      !status.trusted ? { disabled: true, reason: L('Führt Programme aus und ist im eingeschränkten Modus gesperrt.', 'Runs programs and is blocked in restricted mode.') } : needsProject ? { disabled: true, reason: L('Benötigt ein AL-Projekt.', 'Needs an AL project.') } : {})
  ];
  return {
    id: 'home', title: 'AL Agentura', subtitle: L('Struktur, Regeln und Prüfungen für Business-Central-AL-Projekte', 'Structure, rules and checks for Business Central AL projects'), icon: 'logo',
    blocks: [
      { kind: 'chips', chips },
      { kind: 'callout', tone: 'info', title: NEXT[step].title, text: NEXT[step].text },
      ...(status.alInstalled ? [] : [{ kind: 'callout' as const, tone: 'warn' as const, title: L('AL Language fehlt', 'AL Language missing'), text: L('Die Microsoft-Erweiterung „AL Language“ ist nicht installiert. „Bereitschaft prüfen“ führt durch die Installation.', 'The Microsoft extension "AL Language" is not installed. "Check readiness" guides you through the installation.') }]),
      { kind: 'cards', cards }
    ],
    actions: []
  };
}
