/** Standard test and acceptance lists. They state what to check, never that it was checked. */
export interface ProjectFacts {
  /** An AL project (app.json or al-agentura.json) was found. */
  readonly al: boolean;
  readonly testApp: boolean;
  readonly controlAddIn: boolean; readonly documentationOnly?: boolean;
  /** Only the ticket's own section is edited. */
  readonly ticketOnly?: boolean;
  readonly harness: boolean;
}

export function testDefaults(facts: ProjectFacts, language: 'de' | 'en'): string[] {
  const de = language === 'de';
  if (facts.ticketOnly) return de
    ? ['Nur der eigene Ticketabschnitt wurde geändert (Diff der Ticketdatei geprüft).', 'Status- und Datumsschreibweise entsprechen der Ticketdatei.', 'Ergebnis und offene Punkte im Ticket dokumentiert.']
    : ['Only the own ticket section was changed (diff of the ticket file checked).', 'Status and date spelling match the ticket file.', 'Result and open points documented in the ticket.'];
  // A documentation ticket is checked as documentation; compiling and tests would only stay open.
  if (facts.documentationOnly) return [
    de ? 'Dokumentation mit Quellcode und Konfiguration abgeglichen.' : 'Documentation compared with source code and configuration.',
    de ? 'Verweise in der Dokumentation geprüft.' : 'References in the documentation checked.',
    ...(facts.harness ? [de ? 'Quality Gates (`node harness/run.mjs`) ausgeführt.' : 'Quality gates (`node harness/run.mjs`) executed.'] : []),
    de ? 'Testergebnisse und bekannte Einschränkungen dokumentiert.' : 'Test results and known limitations documented.'
  ];
  return [
    ...(facts.al
      ? de ? ['AL-Projekt erfolgreich kompiliert.', 'Keine neuen Compilerfehler oder relevanten Warnungen.'] : ['AL project compiles successfully.', 'No new compiler errors or relevant warnings.']
      : de ? ['Projekt erfolgreich gebaut.', 'Keine neuen Fehler oder relevanten Warnungen.'] : ['Project builds successfully.', 'No new errors or relevant warnings.']),
    de ? 'Implementierte Anforderungen funktional überprüft.' : 'Implemented requirements verified functionally.',
    de ? 'Relevante bestehende automatisierte Tests ausgeführt.' : 'Relevant existing automated tests executed.',
    de ? 'Neue automatisierte Tests bei Bedarf ergänzt.' : 'New automated tests added where needed.',
    ...(facts.testApp ? [de ? 'Tests der Test-App ausgeführt.' : 'Tests of the test app executed.'] : []),
    ...(facts.controlAddIn ? [de ? 'ControlAddIn-Oberfläche und Bridge überprüft.' : 'ControlAddIn user interface and bridge verified.'] : []),
    ...(facts.harness ? [de ? 'Quality Gates (`node harness/run.mjs`) ausgeführt.' : 'Quality gates (`node harness/run.mjs`) executed.'] : []),
    de ? 'Relevante Fehler- und Grenzfälle überprüft.' : 'Relevant error and edge cases verified.',
    de ? 'Bestehende Funktionalität auf Regressionen überprüft.' : 'Existing functionality checked for regressions.',
    de ? 'Testergebnisse und bekannte Einschränkungen dokumentiert.' : 'Test results and known limitations documented.'
  ];
}

export function approvalDefaults(hasAcceptance: boolean, language: 'de' | 'en', ticketOnly = false): string[] {
  const de = language === 'de';
  if (ticketOnly) return [
    de ? 'Alle definierten Anforderungen vollständig umgesetzt.' : 'All defined requirements fully implemented.',
    ...(hasAcceptance ? [de ? 'Alle Akzeptanzkriterien erfüllt.' : 'All acceptance criteria met.'] : []),
    de ? 'Keine Änderungen außerhalb des Ticketabschnitts.' : 'No changes outside the ticket section.',
    de ? 'Fachliche beziehungsweise technische Abnahme erfolgt.' : 'Functional or technical acceptance given.'
  ];
  return [
    de ? 'Alle definierten Anforderungen vollständig umgesetzt.' : 'All defined requirements fully implemented.',
    ...(hasAcceptance ? [de ? 'Alle Akzeptanzkriterien erfüllt.' : 'All acceptance criteria met.'] : []),
    ...(de
      ? ['Bestehende Architektur und Projektkonventionen eingehalten.', 'Codequalität und Wartbarkeit sichergestellt.', 'Relevante Tests erfolgreich durchgeführt und dokumentiert.',
        'Technische Dokumentation bei Bedarf aktualisiert.', 'Keine unbeabsichtigten Änderungen außerhalb des Ticketumfangs.', 'Bekannte Einschränkungen und offene Punkte dokumentiert.',
        'Fachliche beziehungsweise technische Abnahme erfolgt.']
      : ['Existing architecture and project conventions respected.', 'Code quality and maintainability ensured.', 'Relevant tests passed and documented.',
        'Technical documentation updated where needed.', 'No unintended changes outside the ticket scope.', 'Known limitations and open points documented.',
        'Functional or technical acceptance given.'])
  ];
}
