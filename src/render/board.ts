import type { ItemPlan, OffstageResult } from '../core/types.ts';
// Results renderer: the footer's next / last-result lines and the drawer's
// winners list. Queries the whole page; re-renders only on change.
const PLACE_TAG = { 1: '1af', 2: '2il', 3: '3ydd', mencion: 'Mención' };

/** A confirmed result, as the poller reads it back from the API. */
export interface WinnerRow {
  workId: string | number;
  placement: string;
  displayName: string;
  item: ItemPlan;
}

export class BoardRend {
  /** Every id below is present in index.html. */
  private readonly $: (sel: string) => HTMLElement;
  private _nowKey: string;

  constructor(root: HTMLElement) {
    this.$ = sel => root.querySelector(sel) as HTMLElement;
    this._nowKey = '';
  }

  setHeader(text: string): void { this.$('#b-header').textContent = text; }
  setStatus(text: string): void { this.$('#b-status').textContent = text; }

  /** A new day: forget the previous run's results. */
  reset(): void {
    this.$('#b-winner-rows').innerHTML = '';
    this.$('#b-last').textContent = 'todavía ninguno';
  }

  setNext(nextItem: ItemPlan | undefined): void {
    const key = String(nextItem?.ordinal);
    if (key === this._nowKey) return;
    this._nowKey = key;
    this.$('#b-next-text').textContent = nextItem
      ? `${nextItem.program.kind === 'ceremony' ? '' : `Comp. ${nextItem.program.comp}: `}${nextItem.program.label}`
      : 'fin del programa';
  }

  addWinner({ workId, placement, displayName, item }: WinnerRow): void {
    const comp = item.program.kind === 'ceremony' ? item.program.label : `Comp. ${item.program.comp}: ${item.program.label}`;
    this._addRow(`bw-${workId}`, placement, displayName, comp);
  }

  /** A competition whose first prize was kept back. */
  addWithheld(item: ItemPlan): void {
    this._addRow(`bw-desierto-${item.ordinal}`, '1', 'Desierto', `Comp. ${item.program.comp}: ${item.program.label}`);
  }

  /** An off-stage result: every prize, last to first, so the first ends on top. */
  addOffstage({ comp, label, theme, prizes }: OffstageResult): void {
    const what = `Comp. ${comp}: ${label}, «${theme}»`;
    if (!prizes.length) this._addRow(`bw-fuera-${comp}`, '', 'Desierto', what);
    for (const p of prizes.slice().reverse()) {
      this._addRow(`bw-fuera-${comp}-${p.pseudonym.replace(/\W/g, '')}`, p.placement, `${p.name} («${p.pseudonym}»)`, what);
    }
  }

  private _addRow(id: string, placement: string, displayName: string, comp: string): void {
    if (this.$(`#${id}`)) return;
    const el = document.createElement('div');
    el.id = id;
    el.className = `b-winner p${placement}`;
    const tag = PLACE_TAG[placement as keyof typeof PLACE_TAG] ?? (placement || '–');
    el.innerHTML = `<span class="place"></span><span><span class="who"></span><span class="comp"></span></span>`;
    (el.querySelector('.place') as HTMLElement).textContent = tag;
    (el.querySelector('.who') as HTMLElement).textContent = displayName;
    (el.querySelector('.comp') as HTMLElement).textContent = comp;
    const last = this.$('#b-last');
    last.innerHTML = `<span class="place"></span> `;
    (last.firstChild as HTMLElement).textContent = tag;
    last.append(displayName);
    const rows = this.$('#b-winner-rows');
    rows.prepend(el);
  }
}
