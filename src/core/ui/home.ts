import { ActionCard, Cell, Page } from './model';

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
  'open-folder': { title: 'Ordner öffnen', text: 'Öffnen Sie den Ordner Ihres AL-Projekts, damit AL Agentura es erkennen kann.' },
  'create-project': { title: 'AL-Projekt anlegen', text: 'Im geöffneten Ordner liegt noch keine app.json. Legen Sie das AL-Projekt zuerst selbst an (z. B. mit „AL: Go!“); danach ergänzt AL Agentura Struktur und Regeln.' },
  complete: { title: 'Projekt ergänzen', text: 'Das AL-Projekt ist da. Als Nächstes ergänzen Sie Struktur, Agent-Dokumentation und Prüfungen. Bestehende Dateien bleiben unverändert.' },
  context: { title: 'Mit einem Ticket arbeiten', text: 'Legen Sie mit „New Ticket“ ein Ticket an und erzeugen Sie dafür ein Kontextpaket für Ihren Agenten.' }
};

export function homePage(status: HomeStatus): Page {
  const step = nextStep(status);
  const needsProject = !status.folder || !status.project;
  const chips: Cell[] = [
    status.project ? { text: `AL-Projekt: ${status.project}`, tone: 'ok' } : { text: status.folder ? 'Kein AL-Projekt' : 'Kein Ordner geöffnet', tone: 'warn' },
    status.structure ? { text: 'Struktur ergänzt', tone: 'ok' } : { text: 'Struktur fehlt', tone: 'muted' },
    status.trusted ? { text: 'Vertrauenswürdig', tone: 'ok' } : { text: 'Eingeschränkter Modus', tone: 'warn' }
  ];
  const card = (id: string, icon: ActionCard['icon'], title: string, text: string, extra: Partial<ActionCard> = {}): ActionCard =>
    ({ id, icon, title, text, ...(step === id ? { primary: true, badge: 'Nächster Schritt', tone: 'info' as const } : {}), ...extra });
  const cards: ActionCard[] = [
    ...(step === 'open-folder' ? [card('open-folder', 'folder', 'Ordner öffnen', 'AL-Projektordner auswählen')] : []),
    card('new-ticket', 'file', 'New Ticket', 'Titel und Anforderungen eingeben, fertig', status.folder ? {} : { disabled: true, reason: 'Benötigt einen geöffneten Ordner.' }),
    card('tickets', 'list', 'Ticket Management', 'Tickets suchen, bearbeiten und Fortschritt sehen', status.folder ? {} : { disabled: true, reason: 'Benötigt einen geöffneten Ordner.' }),
    card('complete', 'project', 'Projekt ergänzen', 'Struktur, Regeln und Prüfungen schrittweise zusammenstellen',
      needsProject ? { disabled: true, reason: 'Benötigt einen geöffneten AL-Projektordner mit app.json.' } : {}),
    card('readiness', 'check', 'Bereitschaft prüfen', 'Was fehlt bis zur Entwicklung?', status.folder ? {} : { disabled: true, reason: 'Benötigt einen geöffneten Ordner.' }),
    card('improve', 'tools', 'Projekt verbessern', 'Fähigkeiten und Module nachrüsten', needsProject ? { disabled: true, reason: 'Benötigt ein AL-Projekt.' } : {}),
    card('context', 'package', 'Kontextpaket', 'Kontext für ein oder mehrere Tickets erzeugen', needsProject ? { disabled: true, reason: 'Benötigt ein AL-Projekt.' } : {}),
    card('drift', 'refresh', 'Kontextstand prüfen', 'Ist die Agent-Dokumentation noch aktuell?', needsProject ? { disabled: true, reason: 'Benötigt ein AL-Projekt.' } : {}),
    card('gates', 'shield', 'Quality Gates', 'Prüfungen des Projekts ausführen',
      !status.trusted ? { disabled: true, reason: 'Führt Programme aus und ist im eingeschränkten Modus gesperrt.' } : needsProject ? { disabled: true, reason: 'Benötigt ein AL-Projekt.' } : {})
  ];
  return {
    id: 'home', title: 'AL Agentura', subtitle: 'Struktur, Regeln und Prüfungen für Business-Central-AL-Projekte', icon: 'logo',
    blocks: [
      { kind: 'chips', chips },
      { kind: 'callout', tone: 'info', title: NEXT[step].title, text: NEXT[step].text },
      ...(status.alInstalled ? [] : [{ kind: 'callout' as const, tone: 'warn' as const, title: 'AL Language fehlt', text: 'Die Microsoft-Erweiterung „AL Language“ ist nicht installiert. „Bereitschaft prüfen“ führt durch die Installation.' }]),
      { kind: 'cards', cards }
    ],
    actions: []
  };
}
