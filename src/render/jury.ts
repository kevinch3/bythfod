import type { Kind } from '../core/types.ts';
// Jury-cam renderer: a picture-in-picture close-up of the adjudicator at their
// table (mic, papers), drawn as inline SVG. Built once; render() only swaps
// mode classes and advances the typewriter caption. juryState: { mode:
// off|listening|speaking|announcing, line, lineT }.
const CHARS_PER_SEC = 28;

// One adjudicator per discipline — panel of four (all fictional).
/** One adjudicator's identity and appearance. */
export interface Judge {
  name: string;
  role: string;
  skin: string;
  hair: string;
  coat: string;
  glasses: boolean;
}

export const JUDGES: Record<string, Judge> = {
  cerdd: { name: 'Alwena Sain', role: 'Beirniad Cerdd', skin: '#d9a878', hair: '#17090b', coat: '#241626', glasses: true },
  llen: { name: 'Mabon Bethel', role: 'Beirniad Llên', skin: '#c08a58', hair: '#4a4a54', coat: '#1e2c20', glasses: true },
  dawns: { name: 'Tegwen Enfys', role: 'Beirniad Dawns', skin: '#e8c098', hair: '#6a2c10', coat: '#3a1630', glasses: false },
  offer: { name: 'Osian Zorzal', role: 'Beirniad Offerynnol', skin: '#b87848', hair: '#0e0e14', coat: '#142038', glasses: false },
};

export function judgeFor(kind: Kind): Judge {
  if (['recitacion', 'cydadrodd', 'ceremony'].includes(kind)) return JUDGES.llen;
  if (kind === 'dawns') return JUDGES.dawns;
  if (kind === 'instrumental') return JUDGES.offer;
  return JUDGES.cerdd; // solo, coro, conjunto, parti, deuawd
}

export class JuryRend {
  private readonly root: HTMLElement;
  private readonly $caption: HTMLElement;
  private _mode: string | null;
  private _shown: string;
  /** The current judge's NAME, used to skip redundant re-renders. */
  private _judge: string | null;
  private _noGlasses = false;

  constructor(rootEl: HTMLElement) {
    this.root = rootEl;
    this.root.innerHTML =
      `<svg class="j-cam" viewBox="0 0 340 190" aria-hidden="true">` +
        `<rect width="340" height="190" fill="#141B36"/><ellipse class="j-glow" cx="170" cy="60" rx="150" ry="110"/>` +
        `<path class="j-coat" d="M92 190q78-100 156 0z"/>` +
        `<ellipse class="j-skin" cx="170" cy="78" rx="34" ry="40"/>` +
        `<path class="j-hair" d="M136 72q0-44 34-44t34 44q-34-24-68 0z"/>` +
        `<path class="j-glasses" d="M146 78h20v10h-20zM174 78h20v10h-20zM166 82h8"/>` +
        `<path class="j-eyes" d="M152 84h8m20 0h8"/>` +
        `<ellipse class="j-mouth" cx="170" cy="101" rx="7" ry="2"/>` +
        `<path d="M170 38a34 40 0 0 1 34 40a34 40 0 0 1-34 40z" opacity=".16"/>` +
        `<rect y="172" width="340" height="18" fill="#2E1B0E"/>` +
        `<rect x="52" y="164" width="64" height="10" rx="2" fill="#F5F3EE"/><rect class="j-envelope" x="60" y="148" width="48" height="30" rx="3"/>` +
        `<rect x="246" y="112" width="6" height="62" fill="#9AA0AC"/><rect x="239" y="100" width="20" height="26" rx="8" fill="#C9CED8"/>` +
      `</svg>` +
      `<div class="j-text"><div class="j-label"></div><div class="j-role"></div><div class="j-caption" hidden></div></div>`;
    this.$caption = this.root.querySelector('.j-caption') as HTMLElement;
    this._mode = null;
    this._shown = '';
    this._judge = null;
    this.setJudge(JUDGES.cerdd);
  }

  setJudge(judge: Judge): void {
    if (this._judge === judge.name) return;
    this._judge = judge.name;
    this._noGlasses = !judge.glasses;
    this.root.style.setProperty('--j-skin', judge.skin);
    this.root.style.setProperty('--j-hair', judge.hair);
    this.root.style.setProperty('--j-coat', judge.coat);
    (this.root.querySelector('.j-label') as HTMLElement).textContent = judge.name;
    (this.root.querySelector('.j-role') as HTMLElement).textContent = judge.role;
    this._applyClass();
  }

  _applyClass(): void {
    this.root.className = `jury mode-${this._mode ?? 'off'}${this._noGlasses ? ' no-glasses' : ''}`;
  }

  render({ mode, line, lineT = 0 }: { mode: string; line?: string; lineT?: number }): void {
    if (mode !== this._mode) {
      this._mode = mode;
      this._applyClass();
    }
    const visible = (mode === 'speaking' || mode === 'announcing') && line
      ? line.slice(0, Math.floor(lineT * CHARS_PER_SEC))
      : '';
    if (visible !== this._shown) {
      this._shown = visible;
      this.$caption.hidden = !visible;
      this.$caption.textContent = visible;
    }
  }
}
