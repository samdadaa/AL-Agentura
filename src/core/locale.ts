/** The language of everything AL Agentura shows and generates. Pure; the extension sets it once from VS Code. */
export type Language = 'de' | 'en';

let current: Language = 'de';

export function setLanguage(value: Language): void { current = value; }
export const language = (): Language => current;
/** German and English wording of one text, side by side where it is used. */
export const L = (de: string, en: string): string => (current === 'en' ? en : de);
