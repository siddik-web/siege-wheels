import './hud.css';
import { Sfx } from './audio';

export type HudMode = 'play' | 'paused' | 'over';

export interface HudCrew {
  name: string;
  role: string;
  color: string;
  portrait: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  /** highlighted as the active unit */
  active: boolean;
  /** selection is currently allowed (player's aiming phase) */
  selectable: boolean;
}

export interface HudModel {
  turn: { label: string; mine: boolean; progress: string };
  wind: number;
  /** fraction of castle blocks left, 0..1, and raw counts */
  castles: [{ frac: number; left: number; total: number }, { frac: number; left: number; total: number }];
  crew: HudCrew[];
  charge: number; // 0..100
  superState: 'charging' | 'ready' | 'armed';
  superEnabled: boolean;
  useVisible: boolean;
  hint: { text: string; progressive: boolean } | null;
  info: string;
}

export interface HudHandlers {
  select(index: number): void;
  use(): void;
  toggleSuper(): void;
  pause(): void;
}

const HINT_KEY = 'siege-wheels:aim-hint-done';
let aimHintDone = false;
try { aimHintDone = localStorage.getItem(HINT_KEY) === '1'; } catch { /* storage unavailable */ }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

/** Writes only when the value changed, so per-frame updates cost nothing when nothing moved. */
class Cache {
  private seen = new Map<string, Map<HTMLElement, string>>();
  private changed(kind: string, node: HTMLElement, value: string) {
    let m = this.seen.get(kind);
    if (!m) this.seen.set(kind, m = new Map());
    if (m.get(node) === value) return false;
    m.set(node, value);
    return true;
  }
  text(node: HTMLElement, kind: string, value: string) { if (this.changed(`t${kind}`, node, value)) node.textContent = value; }
  attr(node: HTMLElement, name: string, value: string) { if (this.changed(`a${name}`, node, value)) node.setAttribute(name, value); }
  width(node: HTMLElement, frac: number) {
    const w = `${(Math.max(0, Math.min(1, frac)) * 100).toFixed(1)}%`;
    if (this.changed('w', node, w)) node.style.width = w;
  }
  cls(node: HTMLElement, name: string, on: boolean) { if (this.changed(`c${name}`, node, on ? '1' : '0')) node.classList.toggle(name, on); }
}

interface CardRefs { root: HTMLButtonElement; fill: HTMLElement; trail: HTMLElement; hp: HTMLElement }
interface MeterRefs { root: HTMLElement; fill: HTMLElement; trail: HTMLElement; pct: HTMLElement; blocks: HTMLElement; frac: number }

export class BattleHud {
  private root: HTMLElement;
  private hud = el('div', 'hud');
  private cache = new Cache();
  private meters!: [MeterRefs, MeterRefs];
  private cards: CardRefs[] = [];
  private turnBtn!: HTMLButtonElement;
  private turnText!: HTMLElement;
  private progress!: HTMLElement;
  private wind!: HTMLElement;
  private infoPill!: HTMLElement;
  private hintEl!: HTMLElement;
  private bannerLayer!: HTMLElement;
  private useBtn!: HTMLButtonElement;
  private superBtn!: HTMLButtonElement;
  private superFill!: HTMLElement;
  private superLabel!: HTMLElement;
  private superPct!: HTMLElement;
  private lastTurn = '';
  private infoTimer = 0;

  constructor(private handlers: HudHandlers, crewSeed: { name: string; role: string; color: string; portrait: string }[]) {
    this.root = document.getElementById('hud')!;
    this.root.replaceChildren(this.hud);
    this.hud.dataset.mode = 'play';
    this.build(crewSeed);
  }

  // ---------- construction ----------
  private build(seed: { name: string; role: string; color: string; portrait: string }[]) {
    const top = el('header', 'hud-top');
    const mkMeter = (side: 'player' | 'enemy', name: string): MeterRefs => {
      const root = el('div', `meter meter--${side}`, `
        <div class="head"><span class="name">${name}</span><span><span class="pct num">100%</span><span class="blocks num"></span></span></div>
        <div class="track"><div class="trail"></div><div class="fill"></div><i class="mark"></i></div>`);
      return {
        root, frac: 1,
        fill: root.querySelector('.fill')!, trail: root.querySelector('.trail')!,
        pct: root.querySelector('.pct')!, blocks: root.querySelector('.blocks')!
      };
    };
    this.meters = [mkMeter('player', 'YOUR CASTLE'), mkMeter('enemy', 'ENEMY CASTLE')];

    const center = el('div', 'hud-center');
    this.turnBtn = el('button', 'pill pill--turn hit', `
      <span class="dot"></span><span class="turn-text">GET READY</span><span class="sep">·</span>
      <span class="progress num"></span><span class="chev"></span>`);
    this.turnBtn.setAttribute('aria-expanded', 'false');
    this.turnBtn.setAttribute('aria-label', 'Show mission objective');
    this.turnText = this.turnBtn.querySelector('.turn-text')!;
    this.progress = this.turnBtn.querySelector('.progress')!;
    this.turnBtn.addEventListener('click', () => { Sfx.click(); this.toggleInfo(); });
    this.wind = el('div', 'pill pill--wind', 'WIND: CALM');
    this.infoPill = el('div', 'pill pill--info');
    this.infoPill.hidden = true;
    center.append(this.turnBtn, this.wind, this.infoPill);

    const right = el('div', 'right');
    const pause = el('button', 'hud-btn hud-btn--pause hit', '<span class="bars"><i></i><i></i></span>');
    pause.setAttribute('aria-label', 'Pause');
    pause.addEventListener('click', () => { Sfx.click(); this.handlers.pause(); });
    right.append(this.meters[1].root, pause);
    top.append(this.meters[0].root, center, right);

    this.bannerLayer = el('div', 'banner-layer');
    this.hintEl = el('div', 'pill hint');

    const bottom = el('footer', 'hud-bottom hit');
    const crew = el('div', 'crew');
    seed.forEach((c, i) => {
      const root = el('button', 'card', `
        <span class="face"><img alt="" src="${c.portrait}"><span class="key num">${i + 1}</span></span>
        <span class="info">
          <span class="name">${c.name}</span>
          <span class="meta"><span class="role">${c.role}</span><span class="hp num"></span></span>
          <span class="hpbar"><i class="trail"></i><i class="fill"></i></span>
        </span>
        <span class="badge badge--active">ACTIVE</span><span class="badge badge--out">OUT</span>`);
      root.style.setProperty('--accent', c.color);
      root.setAttribute('aria-label', `Select ${c.name}`);
      root.addEventListener('click', () => this.handlers.select(i));
      this.cards.push({ root, fill: root.querySelector('.fill')!, trail: root.querySelector('.trail')!, hp: root.querySelector('.hp')! });
      crew.append(root);
    });

    const actions = el('div', 'actions');
    this.useBtn = el('button', 'act act--use', 'USE ABILITY');
    this.useBtn.hidden = true;
    this.useBtn.addEventListener('click', () => { Sfx.click(); this.handlers.use(); });
    this.superBtn = el('button', 'act act--super', `<span class="fillbar"></span><span class="label">SUPER</span><span class="pct num">0%</span>`);
    this.superFill = this.superBtn.querySelector('.fillbar')!;
    this.superLabel = this.superBtn.querySelector('.label')!;
    this.superPct = this.superBtn.querySelector('.pct')!;
    this.superBtn.addEventListener('click', () => { Sfx.click(); this.handlers.toggleSuper(); });
    actions.append(this.useBtn, this.superBtn);
    bottom.append(crew, actions);

    this.hud.append(top, this.bannerLayer, this.hintEl, bottom);
  }

  // ---------- public API ----------
  setMode(mode: HudMode) { this.hud.dataset.mode = mode; }

  /** Called when the player has completed their first shot: the aim hint never comes back. */
  completeFirstShot() {
    aimHintDone = true;
    try { localStorage.setItem(HINT_KEY, '1'); } catch { /* ignore */ }
  }

  showObjective(tag: string, title: string, desc: string) {
    const b = el('div', 'banner-objective');
    b.append(el('div', 'tag', tag), el('div', 'title', title), el('div', 'desc', desc));
    b.addEventListener('animationend', () => b.remove());
    this.bannerLayer.append(b);
  }

  private showTurn(text: string, mine: boolean) {
    this.bannerLayer.querySelectorAll('.banner-turn').forEach(n => n.remove());
    const b = el('div', 'banner-turn', text);
    b.dataset.side = mine ? 'player' : 'enemy';
    b.addEventListener('animationend', () => b.remove());
    this.bannerLayer.append(b);
  }

  private toggleInfo(force?: boolean) {
    const open = force ?? this.infoPill.hidden;
    this.infoPill.hidden = !open;
    this.turnBtn.setAttribute('aria-expanded', String(open));
    window.clearTimeout(this.infoTimer);
    if (open) this.infoTimer = window.setTimeout(() => this.toggleInfo(false), 5000);
  }

  /** Flash a meter (shake + trail drain) when its castle lost blocks. */
  private hitMeter(m: MeterRefs) {
    m.root.classList.remove('hit-flash');
    void m.root.offsetWidth; // restart the animation
    m.root.classList.add('hit-flash');
  }

  update(m: HudModel) {
    const c = this.cache;

    // turn pill + banner
    c.text(this.turnText, 't', m.turn.label);
    c.text(this.progress, 'p', m.turn.progress);
    c.attr(this.turnBtn, 'data-side', m.turn.mine ? 'player' : 'enemy');
    if (m.turn.label !== this.lastTurn) {
      if (m.turn.label === 'YOUR TURN' || m.turn.label === 'ENEMY TURN') this.showTurn(m.turn.label, m.turn.mine);
      this.lastTurn = m.turn.label;
    }
    c.text(this.infoPill, 'i', m.info);

    // wind
    const w = m.wind;
    const arrows = w === 0 ? '' : (w > 0 ? '▶' : '◀').repeat(Math.max(1, Math.ceil(Math.abs(w) / 30)));
    const windHtml = w === 0 ? 'WIND: CALM' : `WIND <span class="arrows">${arrows}</span> <span class="num">${Math.abs(w)}</span>`;
    if (this.wind.dataset.k !== windHtml) { this.wind.dataset.k = windHtml; this.wind.innerHTML = windHtml; }

    // castle meters
    m.castles.forEach((cs, i) => {
      const r = this.meters[i];
      const frac = Math.max(0, Math.min(1, cs.frac));
      if (frac < r.frac - 0.001) this.hitMeter(r);
      r.frac = frac;
      c.width(r.fill, frac); c.width(r.trail, frac);
      c.text(r.pct, 'p', `${Math.round(frac * 100)}%`);
      c.text(r.blocks, 'b', `${cs.left}/${cs.total}`);
      c.attr(r.root, 'data-low', String(frac <= 0.3));
    });

    // crew cards
    m.crew.forEach((u, i) => {
      const k = this.cards[i];
      if (!k) return;
      const ratio = u.maxHp > 0 ? Math.max(0, u.hp / u.maxHp) : 0;
      c.cls(k.root, 'is-active', u.alive && u.active);
      c.cls(k.root, 'is-out', !u.alive);
      c.cls(k.root, 'is-locked', !u.selectable);
      c.width(k.fill, ratio); c.width(k.trail, ratio);
      c.text(k.hp, 'h', u.alive ? `${Math.ceil(u.hp)}/${u.maxHp}` : '0');
      c.attr(k.root, 'data-level', ratio > 0.5 ? 'ok' : ratio > 0.25 ? 'warn' : 'danger');
      c.attr(k.root, 'aria-pressed', String(u.alive && u.active));
    });

    // super + ability
    const s = this.superBtn;
    c.attr(s, 'data-state', m.superState);
    if (s.disabled !== !m.superEnabled) s.disabled = !m.superEnabled;
    c.width(this.superFill, m.charge / 100);
    c.text(this.superLabel, 'l', m.superState === 'charging' ? 'SUPER' : m.superState === 'armed' ? 'ARMED!' : 'SUPER READY');
    c.text(this.superPct, 'x', m.superState === 'charging' ? `${Math.floor(m.charge)}%` : '');
    if (this.useBtn.hidden === m.useVisible) this.useBtn.hidden = !m.useVisible;

    // hint pill (the generic aim hint retires after the first shot)
    const hint = m.hint && !(m.hint.progressive && aimHintDone) ? m.hint.text : '';
    if (hint) c.text(this.hintEl, 'h', hint);
    c.cls(this.hintEl, 'on', !!hint);
  }

  destroy() {
    window.clearTimeout(this.infoTimer);
    this.root.replaceChildren();
  }
}
