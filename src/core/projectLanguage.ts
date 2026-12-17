/** The language a project is written in. It stays the same when the VS Code display language changes. */
import { Language } from './locale';
import { writtenLanguage } from './tickets/parser';

export interface LanguageSources {
  /** `al-agentura.json`, `TODO.md` and `AGENTS.md`, as far as they exist. */
  readonly spec?: string;
  readonly tickets?: string;
  readonly agents?: string;
}

const GERMAN = /\b(und|nicht|der|die|das|vor|für|mit|wird|sind|keine?)\b/gi;
const ENGLISH = /\b(and|not|the|before|for|with|are|is|no|read)\b/gi;

/** The language of running text, only when one clearly prevails. */
function proseLanguage(text: string): Language | undefined {
  const count = (pattern: RegExp) => text.match(pattern)?.length ?? 0;
  const de = count(GERMAN), en = count(ENGLISH);
  return de >= 5 && de > 2 * en ? 'de' : en >= 5 && en > 2 * de ? 'en' : undefined;
}

function recorded(spec: string | undefined): Language | undefined {
  try {
    const value = (JSON.parse((spec ?? '{}').replace(/^\uFEFF/, '')) as { language?: unknown }).language;
    return value === 'de' || value === 'en' ? value : undefined;
  } catch { return undefined; }
}

/**
 * The recorded choice first, then what people wrote themselves (the tickets), then the agent instructions.
 * The latter may have been generated in another language, so they decide only without tickets.
 */
export function projectLanguage(sources: LanguageSources): Language | undefined {
  return recorded(sources.spec) ?? (sources.tickets === undefined ? undefined : writtenLanguage(sources.tickets))
    ?? (sources.agents === undefined ? undefined : proseLanguage(sources.agents));
}
