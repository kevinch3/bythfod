import type { ItemPlan, Kind, Rng } from './types.ts';
// Jury feedback generation. Pure module.
// The async interface is the LLM seam: a future LLMFeedbackGenerator drops in
// here, and generateWithTimeout guarantees a stalled generator can never stall
// the show (the engine gets a canned line instead).
import { TodoError } from './roster.ts';

/** What a jury needs in order to say something about an item. */
export interface FeedbackContext {
  item: ItemPlan;
  rng: Rng;
}

export class FeedbackGenerator {
  /** Lines of jury speech, spoken in order. */
  async generate(_ctx: FeedbackContext): Promise<string[]> {
    throw new Error('FeedbackGenerator.generate is abstract');
  }
}

export async function generateWithTimeout(
  generator: FeedbackGenerator,
  ctx: FeedbackContext,
  ms: number,
  fallbackLine: string,
): Promise<string[]> {
  const timeout = new Promise<null>(resolve => setTimeout(() => resolve(null), ms));
  const lines = await Promise.race([generator.generate(ctx).catch(() => null), timeout]);
  return Array.isArray(lines) && lines.length ? lines : [fallbackLine];
}

/**
 * TODO(you) — Learning contribution #3 (~6 lines).
 *
 * Anti-repetition phrase selection: pick one element of `bank` with `rng`,
 * preferring elements NOT present in `recent` (the most recently used
 * fragments). When every element of the bank is recent, still return
 * something valid rather than throwing.
 *
 * Trade-offs: filter-then-pick (simple; falls back to the full bank when the
 * filter empties) vs weight decay (recent items merely unlikely — subtler,
 * keeps variety in tiny banks). The tests only require: never pick a recent
 * fragment while a fresh one exists, and never fail on a saturated bank.
 */
export function pickFragment(bank: string[], recent: string[], rng: Rng): string {
  throw new TodoError('pickFragment: TODO(you) — see the docblock in js/core/feedback.ts');
}

// Provisional fallback until pickFragment is implemented: plain pick.
function pickFrag(bank: string[], recent: string[], rng: Rng): string {
  try { return pickFragment(bank, recent, rng); }
  catch (e) { if (e instanceof TodoError) return rng.pick(bank); throw e; }
}

// ── Phrase banks (es/cy flavored) ──────────────────────────────────────────

const APERTURA = [
  'Diolch yn fawr iawn — gracias a todos los participantes de esta competencia.',
  'Wel, wel — qué nivel hemos escuchado esta tarde.',
  'Da iawn wir. Un certamen muy reñido, felicitaciones a todos.',
  'Llongyfarchiadau a cada uno por animarse a subir al escenario.',
  'Bendigedig! El espíritu del eisteddfod estuvo presente en cada presentación.',
  'Braint oedd gwrando — fue un privilegio escucharlos.',
];

const TECH = {
  solo: [
    'la afinación se sostuvo con seguridad en el registro agudo',
    'el fraseo respiró con naturalidad, chwarae teg',
    'la interpretación mostró un manejo del aire muy maduro',
    'hubo un color de voz cálido, llais hyfryd',
  ],
  recitacion: [
    'la dicción fue clarísima, cada palabra llegó al fondo de la sala',
    'el ritmo del poema se sintió vivo — roedd y geiriau yn dawnsio',
    'la memoria no flaqueó ni un instante',
    'los matices dramáticos estuvieron muy bien dosificados',
  ],
  cydadrodd: [
    'las voces entraron juntas con una precisión admirable',
    'el unísono respiró como una sola voz — un llais, un galon',
    'los contrastes entre voces fueron muy expresivos',
  ],
  coro: [
    'el blend de las voces fue parejo y luminoso',
    'las entradas llegaron limpias en cada frase, da iawn',
    'la afinación del acorde final quedó flotando en la sala',
    'el balance entre cuerdas mostró un trabajo serio de ensayo',
  ],
  conjunto: [
    'el ensamble entre voces e instrumentos fue muy prolijo',
    'la energía del grupo contagió a toda la sala',
    'los arreglos se escucharon claros y bien equilibrados',
  ],
  parti: [
    'el entusiasmo del parti se ganó a la audiencia, hyfryd iawn',
    'las voces jóvenes sonaron seguras y bien preparadas',
    'la coordinación del grupo fue notable para su edad',
  ],
  deuawd: [
    'el balance entre las dos voces fue delicado y justo',
    'las voces dialogaron — deuawd go iawn',
    'los unísonos y las terceras quedaron muy bien logrados',
  ],
  dawns: [
    'la figura se mantuvo firme en cada vuelta, camau glân',
    'el footwork fue preciso y liviano',
    'la pareja mantuvo la elegancia del estilo tradicional',
    'la coordinación del set fue impecable',
  ],
  instrumental: [
    'el ensamble mantuvo el tempo con firmeza',
    'la articulación fue limpia en los pasajes rápidos',
    'el diálogo entre los instrumentos se disfrutó de principio a fin',
  ],
  ceremony: [
    'la obra presentada honra la tradición literaria de la Wladfa',
  ],
};

// What to work on next, one per entrant; each reads after "Para crecer:".
const VOICE_ADVICE = [
  'cuidar las consonantes finales',
  'respirar antes de la frase larga, no en el medio',
  'cantar los pianos con la misma energía que los fuertes',
  'levantar la vista de la carpeta',
  'dejar que el silencio también cuente',
  'escuchar más el piano en las entradas',
];
const WORD_ADVICE = [
  'bajar la velocidad en la última estrofa',
  'mirar al fondo de la sala',
  'darle aire a cada punto',
  'guardar la emoción para el verso que la pide',
  'apoyar los pies y soltar las manos',
  'no apurar el título',
];
const DANCE_ADVICE = [
  'terminar cada figura antes de empezar la otra',
  'mantener los hombros quietos',
  'pisar más liviano en las vueltas',
  'mirarse más entre ustedes',
  'cuidar las distancias en la fila',
  'sonreír también en los pasos difíciles',
];
const PLAYING_ADVICE = [
  'afinar juntos antes de subir',
  'practicar despacio el pasaje rápido',
  'dejar cantar la melodía por encima del acompañamiento',
  'cuidar los finales de frase',
  'marcar menos el pulso con el pie',
  'buscar más contraste entre las partes',
];
const ADVICE: Partial<Record<Kind, readonly string[]>> = {
  recitacion: WORD_ADVICE, cydadrodd: WORD_ADVICE, dawns: DANCE_ADVICE, instrumental: PLAYING_ADVICE,
};

const COLOR = [
  'Fel y dywedwn yn y Wladfa: el arte nos une.',
  'Roedd hiraeth yn y neuadd — había emoción en la sala.',
  'Así se mantiene viva la tradición, diolch o galon.',
  'La decisión no fue fácil para este jurado.',
  'Cofiwch — lo importante es la música que compartimos.',
];

const DESIERTO_LINES = [
  'Tras deliberar, este jurado considera que el nivel requerido no se alcanzó en esta ocasión.',
  'Fue una decisión difícil — anodd iawn — pero el premio quedará desierto esta vez.',
];

const ENTRANT_TEMPLATES = [
  'Sobre {name}: {tech}.',
  '{name} — {tech}.',
  'En el caso de {name}, {tech}.',
];

export class TemplateFeedbackGenerator extends FeedbackGenerator {
  /** The last few fragments used, so pickFragment can avoid repeating them. */
  recent: string[];

  constructor() {
    super();
    this.recent = [];
  }

  _remember(fragment: string): void {
    this.recent.push(fragment);
    if (this.recent.length > 8) this.recent.shift();
  }

  override async generate({ item, rng }: FeedbackContext): Promise<string[]> {
    const kind = item.program.kind;
    const tech = TECH[kind as keyof typeof TECH] ?? TECH.solo;
    const lines: string[] = [];
    const advice = rng.split('advice').shuffle(ADVICE[kind] ?? VOICE_ADVICE);
    const present = item.entrants.filter(e => !e.absent);
    const adviceFor = (i: number) => advice[i % advice.length];

    const opening = pickFrag(APERTURA, this.recent, rng);
    this._remember(opening);
    lines.push(opening);

    if (item.placements === 'desierto') {
      lines.push(pickFrag(DESIERTO_LINES, this.recent, rng));
      lines.push(...present.map((e, i) => `${e.displayName}. Para crecer: ${adviceFor(i)}.`));
      return lines;
    }

    // Everyone who came hears something, in programme order: the prizes stay a surprise.
    const placed = new Set(item.placements.map(p => p.entrantKey));
    for (const [i, { key, displayName }] of present.entries()) {
      if (!placed.has(key)) {
        lines.push(`${displayName}, gracias por animarse. Para crecer: ${adviceFor(i)}.`);
        continue;
      }
      const t = pickFrag(tech, this.recent, rng);
      this._remember(t);
      const tpl = rng.pick(ENTRANT_TEMPLATES);
      lines.push(`${tpl.replace('{name}', displayName).replace('{tech}', t)} Para crecer: ${adviceFor(i)}.`);
    }

    lines.push(pickFrag(COLOR, this.recent, rng));
    return lines;
  }
}
