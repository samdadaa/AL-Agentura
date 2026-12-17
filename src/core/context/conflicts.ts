/** Project rules that ask for more reading than a context package names. They are reported, never overridden. */

/** Heading of the generated AGENTS.md that lets a context package replace the general reading list. */
const AUTHORIZED = /^##\s+(Liegt ein Kontextpaket vor|If there is a context package)\s*$/m;
const HEADING = /^#{1,3}\s.*(pflichtlektüre|vor jeder (änderung|arbeit)|before (any|every|each) (change|task)|must read|mandatory reading)/i;
/** Documents whose unconditional reading a focused package is meant to avoid. */
const BROAD = /docs\/(PROJECT|ARCHITECTURE|QUALITY|AGENT_START|INTERFACES|TESTS)\.md|TODO\.md|\bREADME\.md|docs\/modules\//g;

export const allowsPackage = (agents: string): boolean => AUTHORIZED.test(agents);

export function broadReading(agents: string): readonly string[] {
  if (AUTHORIZED.test(agents)) return [];
  const found = new Set<string>();
  let inside = false;
  for (const line of agents.split(/\r?\n/)) {
    if (/^#{1,3}\s/.test(line)) inside = HEADING.test(line);
    // A line with a condition ("bei …", "wenn …") is not unconditional.
    if ((inside || /erstmals im projekt: zuerst/i.test(line)) && !/^\s*[-*]?\s*(\d+\.\s*)?(bei|wenn|nur|if|when)\b/i.test(line))
      for (const match of line.matchAll(BROAD)) found.add(match[0]);
  }
  return [...found];
}
