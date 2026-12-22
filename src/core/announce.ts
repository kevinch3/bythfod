import type { CeremonyScene, Rite } from './timeline.ts';
import type { DayPlan, ItemPlan, LanguageCode, Mishap, OffstageResult } from './types.ts';
// What the announcer says as an item takes the stage. Pure module: main.ts
// hands the result to the synth, which says it in made-up speech and captions it.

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

/** What the hosts say at each beat of the opening and closing; null when they let the music speak. */
export function riteLine(rite: Rite, { president, honours }: DayPlan, honourIdx = 0): Announcement | null {
  switch (rite) {
    case 'welcome':
      return { text: 'Croeso, bienvenidas y bienvenidos al Eisteddfod Bythfod. De pie para el himno argentino.', lang: 'es' };
    case 'tribute':
      return { text: `Preside esta jornada ${president.name}, ${president.tribute}. Diolch o galon.`, lang: 'es' };
    case 'honour': {
      const h = honours[honourIdx];
      return h ? { text: `${h.title}: ${h.name}.`, lang: 'es' } : null;
    }
    case 'farewell':
      return { text: 'Gracias por acompañarnos. De pie para el himno galés.', lang: 'es' };
    case 'anthem':
    case 'hymn': return null;
  }
}

/**
 * The hosts look for the hidden winner; `call` counts from 1. A winner with no
 * pseudonym (`byName`) is simply asked up once.
 */
export function summonLine(pseudonym: string, call: number, byName = false): Announcement {
  if (byName) return { text: `Pedimos a ${pseudonym} que se acerque al escenario.`, lang: 'es' };
  const text = call === 1 ? `Que se ponga de pie «${pseudonym}».`
    : call === 2 ? `Por segunda vez: que se ponga de pie «${pseudonym}».`
    : `Por tercera y última vez: ¿dónde está «${pseudonym}»?`;
  return { text, lang: 'es' };
}

/** How the hosts explain a mishap, in the language of the competition. */
export function mishapLine(mishap: Mishap['kind'], name: string, lang: LanguageCode): Announcement {
  const lines: Record<Mishap['kind'], Record<LanguageCode, string>> = {
    absent: {
      es: `¿${name}? ¿Está en la sala? No se presenta. Seguimos.`,
      cy: `${name}? Ydych chi yma? Nac ydy. Ymlaen â ni.`,
    },
    mic: {
      es: 'Un momento, por favor: el micrófono no funciona. Ahora sí.',
      cy: "Un funud, os gwelwch yn dda: dydy'r meicroffon ddim yn gweithio. Dyna ni.",
    },
    late: {
      es: `Cambio de orden: ${name} actúa al final.`,
      cy: `Newid yn y drefn: ${name} yn olaf.`,
    },
  };
  return { text: lines[mishap][lang], lang };
}

/** Who got through the preliminary round, in the order they will perform. */
export function prelimLine({ entrants, prelim, program: { language: lang } }: ItemPlan): Announcement {
  const names = entrants.map(e => e.displayName);
  const list = `${names.slice(0, -1).join(', ')} ${lang === 'cy' ? 'a' : 'y'} ${names.at(-1)}`;
  const text = lang === 'cy'
    ? `Rhagbrawf: ${prelim?.heard} yn cystadlu. Ar y llwyfan: ${list}.`
    : `En la preliminar se presentaron ${prelim?.heard}. Llegan al escenario ${list}.`;
  return { text, lang };
}

/**
 * What is said at each ceremony scene, in the ceremony's language; null when the
 * music speaks. Everything here is invented: no real ceremony's words.
 */
export function sceneLine(scene: CeremonyScene, item: ItemPlan): Announcement | null {
  const lang = item.program.language;
  const winner = item.entrants[0];
  const name = winner?.displayName ?? '';
  const from = winner?.hometown ?? '';
  const lines: Partial<Record<CeremonyScene, Record<LanguageCode, string>>> = {
    sword: {
      es: '¿Hay paz? ¡Paz! ¿Hay paz? ¡Paz! ¿Hay paz? ¡Paz!',
      cy: 'A oes heddwch? Heddwch! A oes heddwch? Heddwch! A oes heddwch? Heddwch!',
    },
    verdict: {
      es: 'El jurado leyó todos los trabajos. Uno se eleva sobre los demás y merece el premio.',
      cy: "Darllenodd y beirniad bob cerdd. Mae un yn codi uwchlaw'r lleill ac yn haeddu'r wobr.",
    },
    escort: {
      es: `Ganó ${name}, de ${from}. Sus acompañantes lo llevan al escenario.`,
      cy: `Yr enillydd yw ${name}, o ${from}. Dyma'r osgordd yn ei arwain i'r llwyfan.`,
    },
    poem: {
      es: (item.verses ?? []).join(' '),
      cy: (item.verses ?? []).join(' '),
    },
    gift: {
      es: `La comisión entrega a ${name} un recuerdo de esta noche.`,
      cy: `Mae'r pwyllgor yn cyflwyno rhodd i ${name}.`,
    },
  };
  const line = lines[scene];
  return line ? { text: line[lang], lang } : null;
}
