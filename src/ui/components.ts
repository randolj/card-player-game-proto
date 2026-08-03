import { getCardArtUrl } from '../art/sprites';
import { sfx } from '../core/audio';
import { h } from '../core/dom';
import { getAbility, type CardDef } from '../data/cards';
import { copiesToNextLevel, levelMultiplier, MAX_LEVEL, RARITY_INFO } from '../data/rarity';
import { store } from '../meta/store';
import { navigate } from './router';

export interface CardElOpts {
  size?: 'sm' | 'md' | 'lg';
  level?: number;
  copies?: number;
  locked?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  badge?: string | null;
  showProgress?: boolean;
  onClick?: (e: MouseEvent) => void;
}

export function cardEl(card: CardDef, opts: CardElOpts = {}): HTMLElement {
  const size = opts.size ?? 'md';
  const level = opts.level ?? 1;
  const info = RARITY_INFO[card.rarity];

  const classes = ['card', `card--${size}`, `rarity-${card.rarity}`];
  if (opts.locked) classes.push('is-locked');
  if (opts.selected) classes.push('is-selected');
  if (opts.dimmed) classes.push('is-dimmed');

  const progress = opts.showProgress && !opts.locked ? copiesToNextLevel(card.rarity, opts.copies ?? 0) : null;
  const pct = progress
    ? Math.round((((opts.copies ?? 0) - (progress.at - progress.need)) / progress.need) * 100)
    : 100;

  const el = h(
    'div',
    {
      class: classes.join(' '),
      attrs: { role: opts.onClick ? 'button' : null, tabindex: opts.onClick ? '0' : null },
      style: { '--rarity': info.color, '--rarity2': info.color2 } as any,
      on: opts.onClick
        ? {
            click: (e: MouseEvent) => {
              sfx('click');
              opts.onClick!(e);
            },
            keydown: (e: KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                sfx('click');
                opts.onClick!(e as unknown as MouseEvent);
              }
            },
          }
        : undefined,
    },
    h(
      'div',
      { class: 'card__inner' },
      h('div', { class: 'card__cost', text: String(card.cost) }),
      h('div', {
        class: 'card__art',
        style: { backgroundImage: `url(${getCardArtUrl(card.id)})` },
      }),
      h(
        'div',
        { class: 'card__plate' },
        h('div', { class: 'card__name', text: card.name }),
        h('div', { class: 'card__role', text: opts.locked ? 'Not owned' : `Lv ${level} · ${card.role}` }),
      ),
      opts.badge ? h('div', { class: 'card__badge', text: opts.badge }) : null,
      progress
        ? h(
            'div',
            { class: 'card__progress', attrs: { title: `${progress.need} more to reach Lv ${level + 1}` } },
            h('i', { style: { width: `${Math.max(4, Math.min(100, pct))}%` } }),
          )
        : null,
      opts.locked ? h('div', { class: 'card__lock', text: '🔒' }) : null,
    ),
  );
  return el;
}

function statRow(label: string, value: string, hint?: string): HTMLElement {
  return h(
    'div',
    { class: 'stat' },
    h('span', { class: 'stat__k', text: label }),
    h('span', { class: 'stat__v', text: value }),
    hint ? h('span', { class: 'stat__h', text: hint }) : null,
  );
}

/** Full stat + ability readout for a card at a given level. */
export function cardDetail(card: CardDef, level: number): HTMLElement {
  const mul = levelMultiplier(level);
  const st = card.stats;
  const ability = getAbility(card);
  const traits: string[] = [];
  if (st.flying) traits.push('Flying');
  if (st.cleave) traits.push('Cleave');
  if (st.splashRadius) traits.push('Splash');
  if (st.attackType === 'projectile') traits.push('Ranged');
  if (st.armor > 0) traits.push(`Armor ${st.armor}`);

  return h(
    'div',
    { class: 'detail' },
    h(
      'div',
      { class: 'detail__head' },
      h('div', { class: `detail__rarity rarity-${card.rarity}`, text: RARITY_INFO[card.rarity].label }),
      h('h3', { text: card.name }),
      h('p', { class: 'detail__sub', text: card.subtitle }),
    ),
    h('p', { class: 'detail__blurb', text: card.blurb }),
    h(
      'div',
      { class: 'detail__stats' },
      statRow('Energy', String(card.cost)),
      statRow('Health', String(Math.round(st.hp * mul))),
      statRow('Damage', String(Math.round(st.damage * mul))),
      statRow('Attacks', `${(1 / st.attackCooldown).toFixed(1)}/s`),
      statRow('Range', st.attackType === 'projectile' ? `${st.attackRange}` : 'Melee'),
      statRow('Speed', String(st.speed)),
    ),
    traits.length
      ? h(
          'div',
          { class: 'detail__traits' },
          ...traits.map((t) => h('span', { class: 'trait', text: t })),
        )
      : null,
    h(
      'div',
      { class: 'detail__ability' },
      h('div', { class: 'detail__ability-head' }, h('b', { text: ability.name }), h('span', { text: `${ability.cooldown}s` })),
      h('p', { text: ability.description }),
    ),
  );
}

export function levelPill(card: CardDef, copies: number): HTMLElement {
  const level = copies > 0 ? Math.max(1, store.level(card.id)) : 0;
  const next = copiesToNextLevel(card.rarity, copies);
  return h(
    'div',
    { class: 'levelpill' },
    h('b', { text: level >= MAX_LEVEL ? 'MAX' : `Lv ${level}` }),
    h('span', { text: next ? `${copies}/${next.at} copies` : `${copies} copies` }),
  );
}

export function button(label: string, onClick: () => void, cls = 'btn'): HTMLButtonElement {
  return h('button', {
    class: cls,
    text: label,
    on: {
      click: () => {
        sfx('click');
        onClick();
      },
    },
  });
}

export function coinPill(): HTMLElement {
  const el = h('div', { class: 'coins' }, h('span', { class: 'coins__icon', text: '◆' }), h('b', { text: String(store.state.coins) }));
  const b = el.querySelector('b')!;
  const unsub = store.subscribe((s) => {
    b.textContent = String(s.coins);
  });
  // Screens are rebuilt on navigation, so drop the subscription with the node.
  (el as any)._unsub = unsub;
  return el;
}

export function topBar(title: string, opts: { back?: string; right?: HTMLElement[] } = {}): HTMLElement {
  return h(
    'header',
    { class: 'topbar' },
    opts.back
      ? button('‹ Back', () => navigate(opts.back!), 'btn btn--ghost')
      : h('div', { class: 'topbar__spacer' }),
    h('h1', { class: 'topbar__title', text: title }),
    h('div', { class: 'topbar__right' }, ...(opts.right ?? []), coinPill()),
  );
}

export function emptyNote(text: string): HTMLElement {
  return h('p', { class: 'note', text });
}
