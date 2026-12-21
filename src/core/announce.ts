import type { ItemPlan, LanguageCode } from './types.ts';
// What the announcer says as an item takes the stage. Pure module: main.ts
// hands the result to the speech synthesiser.

/** A line for the announcer, in the language it should be read in. */
export interface Announcement {
  text: string;
  lang: LanguageCode;
}

const COMPETITION: Record<LanguageCode, string> = { cy: 'Cystadleuaeth', es: 'Competencia' };

/**
 * The intro segment lasts 4 s (6 s for a ceremony) and the performance starts
 * when it ends, so this has to stay short: number and title, nothing else.
 */
export function announcement(item: ItemPlan): Announcement {
  const { comp, label, language: lang } = item.program;
  const text = comp == null ? `${label}.` : `${COMPETITION[lang]} ${comp}. ${label}.`;
  return { text, lang };
}
