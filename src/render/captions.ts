import { cueAt } from '../core/babble.ts';
import type { Cue } from '../core/babble.ts';

/** Closed captions over the stage. Runs on show time, so they keep up at any speed. */
export class Captions {
  private readonly el: HTMLElement;
  private cues: readonly Cue[] = [];
  private t = 0;
  private shown: Cue | null = null;
  enabled = true;

  constructor(el: HTMLElement) { this.el = el; }

  show(cues: readonly Cue[], lang: string): void {
    this.cues = cues;
    this.t = 0;
    this.el.lang = lang;
    this.paint();
  }

  clear(): void { this.show([], ''); }

  /** Advances by `dt` seconds of show time. */
  tick(dt: number): void {
    this.t += dt;
    this.paint();
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    this.paint();
    return this.enabled;
  }

  private paint(): void {
    const cue = this.enabled ? cueAt(this.cues, this.t) : null;
    if (cue === this.shown) return;
    this.shown = cue;
    this.el.hidden = !cue;
    this.el.textContent = cue?.text ?? '';
  }
}
