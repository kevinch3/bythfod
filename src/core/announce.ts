import type { ItemPlan, LanguageCode, OffstageResult } from './types.ts';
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

const VERDICT: Record<LanguageCode, string> = {
  cy: 'Beirniadaeth cystadleuaeth',
  es: 'Veredicto de la competencia',
};

/** How the announcer calls an earlier competition back for its verdict (4 s). */
export function verdictCall(item: ItemPlan): Announcement {
  const { comp, language: lang } = item.program;
  return { text: `${VERDICT[lang]} ${comp}.`, lang };
}

/**
 * An off-stage result, read in the 8 s while performers settle in: only the
 * first prize is spoken, the rest are in the winners list.
 */
export function offstageResult({ comp, label, language: lang, prizes }: OffstageResult): Announcement {
  const first = prizes.find(p => p.placement === '1');
  const intro = `${COMPETITION[lang]} ${comp}, ${label}.`;
  if (!first) return { text: `${intro} ${lang === 'cy' ? 'Neb yn deilwng.' : 'Premio desierto.'}`, lang };
  const prize = lang === 'cy' ? `Gwobr gyntaf i ${first.pseudonym}, sef` : `Primer premio para ${first.pseudonym}, que es`;
  return { text: `${intro} ${prize} ${first.name}.`, lang };
}
