// DOM + inline-SVG stage renderer, drawn as a live broadcast of the hall.
// Performers are placed in a 256×224 logical space (centre x = 128), scaled by
// S and offset inside the 1440×900 frame by #l-performers (see stage.css); the
// fixed scenery below is drawn straight in frame pixels.
// Contract: render({actType, phase, overlay, banner, spotMode, n, actT}).
import { formation, FLOWERS_KNEEL, type Dance } from './choreo.ts';

/** What the engine asks the stage to draw. */
export interface StageState {
  actType: string;
  phase: string;
  overlay: number;
  n: number;
  spotMode: string;
  actT: number;
  banner?: string | null;
  /** Ceremonies only: which scene the standing set shows. */
  scene?: string;
}

/** A per-frame updater: given the frame counter and current state, mutate DOM. */
type Anim = (f: number, state: StageState) => void;

const SVG = (body: string, cls = '') =>
  `<svg class="${cls}" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;

const SCENE = {
  bg: SVG(
    `<defs><linearGradient id="g-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070A14"/><stop offset="1" stop-color="#151B33"/></linearGradient></defs>` +
    `<rect width="1440" height="900" fill="url(#g-wall)"/><rect x="250" width="940" height="552" fill="#0D1226"/>`),
  floor: SVG(
    `<defs><linearGradient id="g-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7A4E26"/><stop offset="1" stop-color="#2E1B0E"/></linearGradient></defs>` +
    `<rect y="552" width="1440" height="258" fill="url(#g-floor)"/>` +
    `<path d="M0 590h1440M0 644h1440" stroke="#1E1209" stroke-width="2" opacity=".6"/>` +
    // The front edge of the stage, and the hall floor below it.
    `<rect y="716" width="1440" height="5" fill="#C29A55" opacity=".45"/><rect y="721" width="1440" height="34" fill="#24150A"/>` +
    `<rect y="755" width="1440" height="53" fill="#120C08"/>` +
    `<rect y="808" width="1440" height="92" fill="#04060D"/>`),
  risers: SVG(
    `<rect x="330" y="440" width="780" height="58" fill="#3B2412"/><rect x="330" y="440" width="780" height="7" fill="#5A3A1E"/>` +
    `<rect x="290" y="496" width="860" height="58" fill="#4B2F18"/><rect x="290" y="496" width="860" height="7" fill="#6B4726"/>`),
  curtains: SVG(
    `<defs><linearGradient id="g-cur" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2A0812"/><stop offset=".3" stop-color="#6A1528"/><stop offset=".55" stop-color="#3A0B18"/><stop offset=".8" stop-color="#5C1223"/><stop offset="1" stop-color="#22060E"/></linearGradient></defs>` +
    `<rect width="270" height="664" fill="url(#g-cur)"/><rect x="1170" width="270" height="664" fill="url(#g-cur)"/>` +
    `<rect width="1440" height="46" fill="#3A0B18"/><rect y="46" width="1440" height="6" fill="#B58A3A"/>`),
  spots: SVG(
    `<defs><linearGradient id="g-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE9B0" stop-opacity=".34"/><stop offset="1" stop-color="#FFE9B0" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="g-pool"><stop offset="0" stop-color="#FFD98A" stop-opacity=".5"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/></radialGradient></defs>` +
    `<g class="s-center"><path d="M695 46h50l130 580H565z" fill="url(#g-beam)"/><ellipse cx="720" cy="590" rx="300" ry="70" fill="url(#g-pool)"/></g>` +
    `<g class="s-duo"><path d="M585 46h46l120 580H465zM817 46h46l120 580H697z" fill="url(#g-beam)"/><ellipse cx="724" cy="590" rx="420" ry="76" fill="url(#g-pool)"/></g>` +
    `<g class="s-choir"><path d="M450 46h50l110 580H330zM695 46h50l115 580H580zM940 46h50l120 580H830z" fill="url(#g-beam)"/><ellipse cx="720" cy="590" rx="540" ry="90" fill="url(#g-pool)"/></g>` +
    `<g class="s-announcer"><path d="M330 46h44l110 680H230z" fill="url(#g-beam)"/><ellipse cx="360" cy="690" rx="200" ry="56" fill="url(#g-pool)"/></g>`),
};

/** A singer, facing the hall. Colours come from --skin / --hair / --robe. */
const FIG_FRONT =
  `<ellipse class="f-shadow" cx="30" cy="147" rx="24" ry="4"/>` +
  `<path class="f-robe" d="M8 62q22-22 44 0l4 86H4z"/><path class="f-light" d="M8 62q22-22 44 0l1 20q-23-14-46 0z"/>` +
  `<ellipse class="f-skin" cx="30" cy="26" rx="15" ry="18"/><path class="f-hair" d="M15 24q0-20 15-20t15 20q-15-12-30 0z"/>` +
  `<path class="f-shade" d="M30 8a15 18 0 0 1 15 18a15 18 0 0 1-15 18z"/>`;
/** Someone sitting in the chair, facing the hall: head lower, lap and shins showing. */
const FIG_SEATED =
  `<ellipse class="f-shadow" cx="30" cy="147" rx="22" ry="4"/>` +
  `<path class="f-trousers" d="M15 104h11v42h-11zM34 104h11v42H34z"/><path class="f-hair" d="M13 142h14v6H13zM33 142h14v6H33z"/>` +
  `<path class="f-robe" d="M10 80q20-18 40 0l3 30H7z"/><path class="f-light" d="M10 80q20-18 40 0v14q-20-12-40 0z"/>` +
  `<ellipse class="f-skin" cx="30" cy="48" rx="15" ry="18"/><path class="f-hair" d="M15 46q0-20 15-20t15 20q-15-12-30 0z"/>` +
  `<path class="f-shade" d="M30 30a15 18 0 0 1 15 18a15 18 0 0 1-15 18z"/>`;
const FIG_BOOK = `<rect class="f-book" x="16" y="80" width="28" height="20" rx="2"/>`;
/** Folk dancers: a full skirt, shawl and Welsh hat, or waistcoat and breeches. */
const FIG_FOLK_F =
  `<ellipse class="f-shadow" cx="30" cy="147" rx="28" ry="4"/>` +
  `<path class="f-folk" d="M12 62q18-18 36 0l2 30l9 56H1l9-56z"/><path class="f-apron" d="M20 92h20l4 54H16z"/>` +
  `<path class="f-shawl" d="M10 64l20 22 20-22v16q-20 14-40 0z"/>` +
  `<ellipse class="f-skin" cx="30" cy="30" rx="14" ry="17"/><path class="f-shade" d="M30 13a14 17 0 0 1 14 17a14 17 0 0 1-14 17z"/>` +
  `<path class="f-hat" d="M10 18h40v6H10zM20 18l3-17h14l3 17z"/><path class="f-apron" d="M15 24h30v5H15z"/>`;
const FIG_FOLK_M =
  `<ellipse class="f-shadow" cx="30" cy="147" rx="24" ry="4"/>` +
  `<path class="f-trousers" d="M13 96h34l3 52H33l-3-34-3 34H10z"/><path class="f-apron" d="M9 64q21-18 42 0l-3 36H12z"/>` +
  `<path class="f-folk" d="M12 62q8-6 14-7l4 16 4-16q6 1 14 7l-3 38H15z"/>` +
  `<ellipse class="f-skin" cx="30" cy="26" rx="15" ry="18"/><path class="f-hair" d="M15 24q0-20 15-20t15 20q-15-12-30 0z"/>` +
  `<path class="f-shade" d="M30 8a15 18 0 0 1 15 18a15 18 0 0 1-15 18z"/>`;

/** Props, each drawn in its own box and anchored at its bottom centre. */
const PROPS: Record<string, { w: number; h: number; svg: string; scale?: number }> = {
  mic: { w: 24, h: 118, svg: `<path d="M12 22v92M3 116h18" stroke="#9AA0AC" stroke-width="3" stroke-linecap="round"/><rect x="6" y="2" width="12" height="22" rx="6" fill="#C9CED8"/>` },
  violin: { w: 64, h: 160, svg: `<g transform="rotate(-24 40 56)"><ellipse cx="40" cy="60" rx="9" ry="13" fill="#8A4B1F"/><rect x="38" y="24" width="4" height="30" fill="#3B2412"/></g><path d="M22 74l40-34" stroke="#F5F3EE" stroke-width="2" stroke-linecap="round"/>` },
  trumpet: { w: 64, h: 160, svg: `<path d="M30 44H4" stroke="#E0B64A" stroke-width="6" stroke-linecap="round"/><path d="M6 44L-8 34v20z" fill="#E0B64A"/><rect x="14" y="38" width="12" height="12" rx="3" fill="#B58A3A"/>` },
  podium: { w: 84, h: 96, svg: `<path d="M10 20h64l-6 76H16z" fill="#4B2F18"/><path d="M4 8h76v14H4z" fill="#6B4726"/><path d="M26 44h32" stroke="#B58A3A" stroke-width="3"/>` },
  atril: { w: 70, h: 104, svg: `<path d="M35 34v64M18 100h34" stroke="#2A335A" stroke-width="6" stroke-linecap="round"/><path d="M6 10h58l-4 26H10z" fill="#1C2648"/><path d="M6 10h58" stroke="#1FB5A6" stroke-width="4"/>` },
  piano: { w: 240, h: 130, svg: `<path d="M6 44q60-34 150-30t78 34v26H6z" fill="#0A0C14"/><path d="M6 44q60-34 150-30t78 34" fill="none" stroke="#2A335A" stroke-width="2"/><rect x="6" y="70" width="228" height="12" fill="#F5F3EE"/><path d="M22 82v46M218 82v46M120 82v46" stroke="#0A0C14" stroke-width="8"/>` },
  steps: { w: 86, h: 70, svg: `<path d="M4 70V50h78v20z" fill="#4B2F18"/><path d="M12 50V30h62v20z" fill="#5A3A1E"/><path d="M20 30V10h46v20z" fill="#6B4726"/><path d="M4 50h78M12 30h62M20 10h46" stroke="#B58A3A" stroke-width="2" opacity=".5"/>` },
  sword: { w: 96, h: 110, svg: `<path d="M6 16h50" stroke="#3B2412" stroke-width="9" stroke-linecap="round"/><path d="M56 16h24" stroke="#D9DEE8" stroke-width="5"/><path d="M80 9v14" stroke="#B58A3A" stroke-width="5" stroke-linecap="round"/><path d="M80 16h12" stroke="#B58A3A" stroke-width="6" stroke-linecap="round"/>` },
  // Drawn large, shown at a size where a seated person's head reaches its back.
  throne: { w: 130, h: 200, scale: .62, svg: `<path d="M22 6q43-12 86 0v110H22z" fill="#5A3A1E"/><path d="M34 20q31-8 62 0v84H34z" fill="#7A1528"/><path d="M10 110h110v34H10z" fill="#6B4726"/><path d="M16 144v54M114 144v54" stroke="#4B2F18" stroke-width="12"/><circle cx="22" cy="6" r="8" fill="#B58A3A"/><circle cx="108" cy="6" r="8" fill="#B58A3A"/>` },
};

export class StageRend {
  static S     = 4;
  static SKINS = ['#E8C3A0','#D9A27C','#B97C52','#8F5A36','#6B4028','#EBCFB4'];
  static HAIRS = ['#241A16','#3B2A1F','#17110F','#6B4A2B','#8A8C91','#2B1B14'];
  static ROBES = ['#243B73','#1C2E5A','#2B4585','#20346A','#2F4C8F'];

  private f: number;
  private _prevType: string | null;
  private _prevPhase: string | null;
  private _anims: Anim[];
  private _sparkling: boolean;
  /** Ceremonies only: the scene the standing set is showing. */
  private _scene: string;
  private readonly _sweep: HTMLElement;
  /** The stage's fixed layers, by id suffix. */
  private readonly L: Record<string, HTMLElement>;

  constructor(stageEl: HTMLElement) {
    this.f     = 0;
    this._prevType   = null;
    this._prevPhase  = null;
    this._anims      = [];   // [(f, state) => void]  per-frame updaters
    this._sparkling  = false;
    this._scene      = '';
    // A spotlight that looks for the winner in the dark hall: above the dimming.
    this._sweep = this._el('div', 'sweep');
    stageEl.append(this._sweep);

    this.L = {};
    ['bg','floor','risers','curtains','performers','spots','audience','overlay','sparkles']
      .forEach(id => { this.L[id] = stageEl.querySelector(`#l-${id}`) as HTMLElement; });

    for (const id of ['bg', 'floor', 'risers', 'curtains', 'spots'] as const) this.L[id].innerHTML = SCENE[id];
    this._buildAudience();
  }

  // ── PUBLIC API ───────────────────────────────────────────────────────

  render(state: StageState): void {
    const f = ++this.f;

    // A ceremony keeps its set from scene to scene: only who is where changes.
    const sameSet = state.actType === 'ceremoni' && this._prevType === 'ceremoni';
    this._scene = state.scene ?? '';
    // Rebuild performer DOM only when act or phase changes
    if (!sameSet && (state.actType !== this._prevType || state.phase !== this._prevPhase)) {
      this._prevType  = state.actType;
      this._prevPhase = state.phase;
      this._buildPerfs(state);
      this.L.spots.dataset.spot = state.actType === 'empty' || !state.actType ? 'none' : state.spotMode || 'center';
      // The risers are for choirs; dances and the ceremony need the open floor.
      this.L.risers.style.display = ['ceremoni', 'president', 'poet', 'longways', 'dancer'].includes(state.actType) ? 'none' : '';
    }

    // Per-frame animations
    this._anims.forEach(fn => fn(f, state));
    if (state.actType !== 'ceremoni') this._sweep.style.opacity = '0';

    // Overlay fade
    this.L.overlay.style.opacity = String(state.overlay ?? 0);

    // Camera flashes from the hall
    const wantSpark = state.phase === 'applause';
    if (wantSpark !== this._sparkling) {
      this._sparkling = wantSpark;
      this._setSparkles(wantSpark);
    }

    // Audience applause hands
    this.L.audience.classList.toggle('applause', state.phase === 'applause');
  }

  // ── AUDIENCE ─────────────────────────────────────────────────────────

  /** Two rows of silhouettes along the bottom edge, with hands for the applause. */
  _buildAudience(): void {
    let s = 7919;
    const rn = () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 4294967295; };
    let body = '';
    for (const { y, r, step, fill } of [{ y: 782, r: 30, step: 104, fill: '#0A0E1C' }, { y: 812, r: 42, step: 148, fill: '#04060D' }]) {
      for (let x = step * 0.4; x < 1440; x += step) {
        const cx = Math.round(x + (rn() - .5) * step * .3), rr = Math.round(r * (.9 + rn() * .2));
        const d = (rn() * 1.2).toFixed(2);
        body += `<g fill="${fill}"><ellipse cx="${cx}" cy="${y + rr * 2.1}" rx="${rr * 1.7}" ry="${rr * 1.3}"/><circle cx="${cx}" cy="${y}" r="${rr}"/>` +
          `<g class="a-hand" style="animation-delay:${d}s"><rect x="${cx - rr - 6}" y="${y - rr - 22}" width="${rr * .55}" height="${rr}" rx="6"/><rect x="${cx + rr * .45 + 6}" y="${y - rr - 22}" width="${rr * .55}" height="${rr}" rx="6"/></g></g>`;
      }
    }
    this.L.audience.innerHTML = SVG(body);
  }

  // ── PERFORMERS ───────────────────────────────────────────────────────

  _buildPerfs(state: StageState): void {
    this.L.performers.innerHTML = '';
    this._anims = [];
    const {actType, n, phase} = state;
    const anim = phase === 'performing' || phase === 'applause';

    switch (actType) {
      case 'choir':     this._choir(n || 12, anim); break;
      case 'solo':      this._soloist(anim);         break;
      case 'duo':       this._duo(anim);             break;
      case 'violin':    this._violinist(anim);       break;
      case 'trumpet':   this._trumpeter(anim);       break;
      case 'reciter':   this._reciter(anim);         break;
      case 'trio':      this._trio(anim);            break;
      case 'dancer':    this._dancer(n || 1, anim);  break;
      case 'longways':  this._longways(n || 8, anim); break;
      case 'ceremoni':  this._ceremoni();            break;
      case 'announcer': this._announcer();           break;
      case 'president': this._president();           break;
      case 'empty':     /* bare dim stage while the jury speaks */ break;
    }

    if (['choir','solo','duo','violin','trumpet','trio'].includes(actType)) {
      this._pianist();
    }

    // Entrance/exit transitions: performers walk in from the wings at the
    // start of a performance and walk off during the applause. Longways and
    // ceremoni keep their own choreography; the pianist stays seated.
    if (['choir', 'solo', 'duo', 'violin', 'trumpet', 'reciter', 'trio', 'dancer'].includes(actType)) {
      if (phase === 'performing') this._walkIn();
      else if (phase === 'applause') this._walkOff();
    }
  }

  _walkers(): HTMLElement[] {
    return ([...this.L.performers.children] as HTMLElement[]).filter(el =>
      el.classList.contains('person') && !el.classList.contains('facing-back'));
  }

  /** Where a performer at logical x leaves the stage: behind the nearer curtain. */
  private _wingDx(x: number): number {
    return (x < 128 ? -(x + 30) : (256 - x) + 30) * StageRend.S;
  }

  _walkIn(): void {
    this._walkers().forEach((el, i) => {
      const startDx = this._wingDx(parseFloat(el.style.left) / StageRend.S);
      const T = 50, delay = i * 4;
      let f0: number | null = null;
      this._anims.push(f => {
        if (f0 === null) f0 = f;
        const t = f - f0 - delay;
        if (t < 0) { el.style.transform = `translateX(${startDx}px)`; return; }
        const p = Math.min(1, t / T);
        if (p >= 1) return; // arrived — the builder's sway takes over
        const ease = 1 - Math.pow(1 - p, 2);
        el.style.transform = `translate(${startDx * (1 - ease)}px, ${Math.sin(t * 0.6) * 3}px)`;
      });
    });
  }

  _walkOff(): void {
    this._walkers().forEach((el, i) => {
      const endDx = this._wingDx(parseFloat(el.style.left) / StageRend.S);
      const T = 55, delay = 12 + i * 3; // a short bow to the applause first
      let f0: number | null = null;
      this._anims.push(f => {
        if (f0 === null) f0 = f;
        const t = f - f0 - delay;
        if (t <= 0) return;
        const p = Math.min(1, t / T);
        el.style.transform = `translate(${endDx * p * p}px, ${p < 1 ? Math.sin(t * 0.6) * 3 : 0}px)`;
      });
    });
  }

  /** A singer's gentle sway, shared by the listed elements. */
  private _sway(els: HTMLElement[], speed: number, phase = 0, amp = 2): void {
    this._anims.push(f => {
      const y = Math.sin(f * speed + phase) * amp;
      for (const el of els) el.style.transform = `translateY(${y}px)`;
    });
  }

  _choir(n: number, anim: boolean): void {
    const rows = [
      {footY: 129, count: Math.min(5, n)},
      {footY: 115, count: Math.min(4, Math.max(0, n - 5))},
      {footY: 101, count: Math.min(3, Math.max(0, n - 9))},
    ];
    let idx = 0;
    for (const row of rows) {
      if (!row.count) continue;
      const sp = 24;
      let x = 128 - ((row.count - 1) * sp) / 2;
      for (let i = 0; i < row.count; i++, idx++, x += sp) {
        const el = this._person(x, row.footY, idx * 3 + 1, idx, FIG_FRONT + FIG_BOOK);
        this.L.performers.appendChild(el);
        if (anim) this._sway([el], .082, idx * .95, 1.6);
      }
    }
  }

  _soloist(anim: boolean): void {
    const p   = this._person(128, 132, 2, 0);
    const mic = this._prop('mic', 136, 133);
    this.L.performers.append(p, mic);
    if (anim) this._sway([p], .06);
  }

  _duo(anim: boolean): void {
    const p1 = this._person(100, 132, 0, 0), m1 = this._prop('mic', 108, 133);
    const p2 = this._person(158, 132, 4, 2), m2 = this._prop('mic', 150, 133);
    this.L.performers.append(p1, m1, p2, m2);
    if (anim) { this._sway([p1], .06); this._sway([p2], .065, 1.1); }
  }

  _violinist(anim: boolean): void {
    const p  = this._person(128, 132, 1, 2);
    const vn = this._prop('violin', 128, 132.5);
    this.L.performers.append(p, vn);
    if (anim) this._sway([p, vn], .07);
  }

  _trumpeter(anim: boolean): void {
    const p  = this._person(128, 132, 4, 3);
    const tr = this._prop('trumpet', 128, 132.5);
    this.L.performers.append(p, tr);
    if (anim) this._sway([p, tr], .07, 0, 1.5);
  }

  _reciter(anim: boolean): void {
    const p   = this._person(128, 132, 0, 4);
    const pod = this._prop('podium', 128, 136);
    this.L.performers.append(p, pod);
    if (anim) this._sway([p], .04, 0, 1.2);
  }

  _trio(anim: boolean): void {
    [96, 128, 160].forEach((x, i) => {
      const p   = this._person(x, 132, i * 2 + 1, i);
      const mic = this._prop('mic', x + 8, 133);
      this.L.performers.append(p, mic);
      if (anim) this._sway([p], .065, i * 1.1);
    });
  }

  _announcer(): void {
    const p1  = this._person(29, 160, 0, 0);
    const p2  = this._person(49, 160, 5, 0);
    const pod = this._prop('atril', 39, 163);
    this.L.performers.append(p1, p2, pod);
    this._sway([p1], .05);
    this._sway([p2], .055, 0.8);
  }

  _pianist(): void {
    // At the keyboard end, behind the instrument; never walks on or off.
    const p     = this._person(190, 133, 0, 4);
    p.classList.add('facing-back');
    const piano = this._prop('piano', 220, 136);
    this.L.performers.append(p, piano);
  }

  /** One or two dancers: a figure of eight, or a couple that swings and promenades. */
  _dancer(n: number, anim: boolean): void {
    this._dance(n <= 1 ? 'solo' : 'duo', Math.min(n, 2), anim);
  }

  /** A folk dance group, as many as the entrant brings: lines, ring, couples turning. */
  _longways(n: number, anim: boolean): void {
    this._dance('longways', Math.max(4, Math.min(n, 12)), anim);
  }

  /** Puts `n` folk dancers on stage and walks them through the dance's figures. */
  _dance(dance: Dance, n: number, anim: boolean): HTMLElement[] {
    const start = formation(dance, n, 0);
    const dancers = start.map(([x, y], i) => this._folkFig(x, y, i, false));
    this.L.performers.append(...dancers);
    // During the applause they stand in their lines to bow and walk off.
    if (anim) this._anims.push((_f, state) => { if (state.phase === 'performing') this._stepDance(dancers, dance, state.actT || 0); });
    return dancers;
  }

  /** Where everyone is `t` seconds into the dance, with a little hop on the beat. */
  _stepDance(dancers: HTMLElement[], dance: Dance, t: number): void {
    formation(dance, dancers.length, t).forEach(([x, y], i) => {
      const el = dancers[i] as HTMLElement;
      this._place(el, x, y);
      el.style.transform = `translateY(${-Math.abs(Math.sin(t * Math.PI * 2.2 + i * 0.4)) * 5}px)`;
    });
  }

  /** Whoever presides, standing before their chair. */
  _president(): void {
    this.L.performers.append(this._prop('throne', 128, 128), this._person(128, 134, 2, 1));
  }

  /**
   * The ceremony's standing set: the chair, the bardic circle behind it, a
   * lectern and the steps up from the hall. Built once; each scene only moves
   * people about. Everything is worked out from the scene and its clock, so a
   * jump into the middle of a ceremony finds everyone where they should be.
   */
  _ceremoni(): void {
    const S = StageRend.S;
    const throne = this._prop('throne', 128, 128);
    // The bardic circle, in pale robes, in a half moon behind the chair.
    const circle = Array.from({ length: 9 }, (_, i) => {
      const dx = (i - 4) * 14;
      const el = this._person(128 + dx, 121 + Math.abs(dx) / 9, i + 1, 0);
      el.style.setProperty('--robe', i % 2 ? '#8796BF' : '#7A8AB5');
      return el;
    });
    const lectern = this._prop('atril', 178, 143);
    const reader = this._person(178, 139, 3, 1);
    const steps = this._prop('steps', 160, 188);
    // Whoever climbs the steps is always in front of them.
    steps.style.zIndex = '1';
    const swordBearers = [this._person(114, 141, 0, 2), this._person(142, 141, 4, 3)];
    const sword = this._prop('sword', 128, 141.5);
    const poet = this._person(150, 190, 2, 4);
    const seated = this._person(128, 131, 2, 4, FIG_SEATED);
    const escorts = [this._person(150, 190, 5, 1), this._person(150, 190, 1, 2)];
    for (const el of escorts) el.style.scale = '.74';
    const girls = Array.from({ length: 6 }, (_, i) => {
      const el = this._figure('person folk female', 128, 148,
        `--skin:${StageRend.SKINS[i % 6]};--hair:${StageRend.HAIRS[(i + 2) % 6]};--folk-sc:#F2F0EA`,
        FIG_FOLK_F + `<circle cx="${i % 2 ? 6 : 54}" cy="70" r="7" fill="#E05A8A"/><circle cx="${i % 2 ? 6 : 54}" cy="70" r="3" fill="#FFD34D"/>`);
      el.style.scale = '.7';
      return el;
    });
    const giver = this._person(156, 137, 1, 3, FIG_FRONT + `<rect x="6" y="74" width="20" height="16" rx="2" fill="#B3284F"/><path d="M16 74v16M6 82h20" stroke="#FFD34D" stroke-width="2"/>`);

    this.L.performers.append(throne, ...circle, lectern, reader, steps, ...swordBearers, sword, poet, seated, ...escorts, ...girls, giver);

    const show = (el: HTMLElement, on: boolean) => { el.style.opacity = on ? '1' : '0'; };
    const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
    // The poet's walk while being fetched: from their seat in the hall, up the steps, to the chair.
    const PATH: [number, number, number][] = [ // [progress, x, footY]
      [0.15, 150, 190], [0.45, 160, 188], [0.6, 160, 171], [0.9, 128, 134],
    ];
    const along = (p: number): [number, number] => {
      if (p <= PATH[0]![0]) return [PATH[0]![1], PATH[0]![2]];
      for (let i = 1; i < PATH.length; i++) {
        const [p1, x1, y1] = PATH[i]!, [p0, x0, y0] = PATH[i - 1]!;
        if (p <= p1) { const t = (p - p0) / (p1 - p0); return [lerp(x0, x1, t), lerp(y0, y1, t)]; }
      }
      return [128, 134];
    };

    this._anims.push((f, state) => {
      const scene = this._scene;
      const t = state.actT || 0;
      const before = ['', 'court', 'sword', 'verdict', 'summon'].includes(scene);
      const p = scene === 'escort' ? t / 14 : before ? 0 : 1;

      show(reader, scene === 'verdict' || scene === 'poem');
      for (const el of [...swordBearers, sword]) show(el, scene === 'sword');
      show(giver, scene === 'gift');
      for (const el of girls) show(el, scene === 'flowers');
      if (scene === 'flowers') {
        this._stepDance(girls, 'flowers', t);
        // Kneeling at the poet's feet to lay the flowers down.
        if (t >= FLOWERS_KNEEL) for (const el of girls) el.style.transform = 'translateY(14px)';
      }

      // The circle sways while the hymn is sung.
      circle.forEach((el, i) => {
        el.style.transform = scene === 'song' ? `translateY(${Math.sin(f * .05 + i) * 1.5}px)` : '';
      });

      // The poet: unseen until fetched, then walked to the chair and seated.
      const sitting = !before && p >= 0.9;
      show(poet, !before && !sitting);
      show(seated, sitting);
      const [px, py] = along(p);
      this._place(poet, px, py);
      // Standing up among the audience, before the escort arrives.
      poet.style.transform = scene === 'escort' && p < 0.15 ? `translateY(${(1 - p / 0.15) ** 2 * 130}px)` : '';

      // The two young escorts come down the steps to fetch them, then flank the chair.
      escorts.forEach((el, i) => {
        show(el, !before);
        const side = i ? 1 : -1;
        if (p >= 0.9 || !before && scene !== 'escort') { this._place(el, 128 + side * 20, 137); return; }
        if (p < 0.3) {
          // From the top of the steps down to the poet's row.
          const k = Math.max(0, (p - 0.1) / 0.2);
          this._place(el, lerp(160 + side * 4, px + side * 9, k), lerp(171, py, k));
          return;
        }
        this._place(el, px + side * 9, py + 1);
      });

      // In the dark, a spotlight sweeps the hall; once found, it stays on the poet.
      const sweep = this._sweep;
      if (scene === 'summon') {
        sweep.style.opacity = '1';
        sweep.style.left = `${720 + Math.sin(t * 1.3) * 520}px`;
        sweep.style.top = '770px';
      } else if (scene === 'escort' && p < 0.45) {
        sweep.style.opacity = '.8';
        sweep.style.left = `${208 + px * S}px`;
        sweep.style.top = `${36 + py * S - 40}px`;
      } else {
        sweep.style.opacity = '0';
      }
    });
  }

  // ── DOM BUILDERS ──────────────────────────────────────────────────────

  /** Puts an element's foot point at logical (x, footY); nearer means in front. */
  private _place(el: HTMLElement, x: number, footY: number): void {
    el.style.left = `${x * StageRend.S}px`;
    el.style.top = `${footY * StageRend.S}px`;
    el.style.zIndex = String(Math.round(footY * 10));
  }

  private _figure(cls: string, x: number, footY: number, vars: string, body: string): HTMLElement {
    const el = this._el('div', cls, vars);
    el.innerHTML = `<svg class="fig" viewBox="0 0 60 150" aria-hidden="true">${body}</svg>`;
    this._place(el, x, footY);
    return el;
  }

  _person(x: number, footY: number, skinIdx: number, robeIdx: number, body = FIG_FRONT): HTMLElement {
    return this._figure('person', x, footY,
      `--skin:${StageRend.SKINS[skinIdx % 6]};--hair:${StageRend.HAIRS[(skinIdx + robeIdx) % 6]};--robe:${StageRend.ROBES[robeIdx % 5]}`, body);
  }

  _folkFig(x: number, footY: number, idx: number, anim: boolean): HTMLElement {
    const female = !(idx & 1);
    const slot   = Math.floor(idx / 2) % 6;
    const sc     = ['#B3284F','#24508C','#2B6B3A','#8C2424','#C06A1E','#256072'][slot];
    const el     = this._figure(`person folk ${female ? 'female' : 'male'}`, x, footY,
      `--skin:${StageRend.SKINS[idx % 6]};--hair:${StageRend.HAIRS[idx % 6]};--folk-sc:${sc}`,
      female ? FIG_FOLK_F : FIG_FOLK_M);

    if (anim) {
      const ph = idx * 1.3;
      this._anims.push(f => {
        const p = f * .09 + ph;
        el.style.transform = `translate(${Math.sin(p) * 4}px,${Math.sin(p * .7) * 3}px)`;
      });
    }
    return el;
  }

  _prop(type: string, x: number, footY: number): HTMLElement {
    const { w, h, svg, scale = 1 } = PROPS[type] as { w: number; h: number; svg: string; scale?: number };
    const el = this._el('div', `prop prop-${type}`);
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" style="left:${-w * scale / 2}px" aria-hidden="true">${svg}</svg>`;
    this._place(el, x, footY);
    return el;
  }

  // ── CAMERA FLASHES ────────────────────────────────────────────────────

  _setSparkles(on: boolean): void {
    const l = this.L.sparkles;
    l.innerHTML = '';
    if (!on) return;
    for (let i = 0; i < 9; i++) {
      l.appendChild(this._el('div', 'flash',
        `left:${Math.floor(60 + Math.random() * 1320)}px;top:${Math.floor(736 + Math.random() * 56)}px;` +
        `animation-delay:${(Math.random() * 2.4).toFixed(2)}s`));
    }
  }

  // ── UTIL ──────────────────────────────────────────────────────────────

  _el(tag: string, cls: string, css = ''): HTMLElement {
    const el = document.createElement(tag);
    el.className = cls;
    if (css) el.style.cssText = css;
    return el;
  }
}
