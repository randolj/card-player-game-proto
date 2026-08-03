import { sfx } from '../../core/audio';
import { clear, h } from '../../core/dom';
import { getCard } from '../../data/cards';
import { MAX_LEVEL, RARITY_INFO } from '../../data/rarity';
import { canAfford, LEGENDARY_PITY, openPack, PACKS, type PackResult, type PackType } from '../../meta/packs';
import { store } from '../../meta/store';
import { button, cardEl, topBar, type Screen } from '../index';

function packTile(pack: PackType, onOpen: (p: PackType) => void): HTMLElement {
  const affordable = canAfford(pack);
  return h(
    'div',
    { class: `packtile${affordable ? '' : ' is-disabled'}`, style: { '--accent': pack.accent } as any },
    h('div', { class: 'packtile__wrap' }, h('div', { class: 'packtile__seal', text: '✦' })),
    h('h3', { text: pack.name }),
    h('p', { text: pack.blurb }),
    h(
      'button',
      {
        class: 'btn btn--primary',
        attrs: { disabled: affordable ? null : 'true' },
        on: {
          click: () => {
            if (!affordable) {
              sfx('error');
              return;
            }
            onOpen(pack);
          },
        },
      },
      h('span', { class: 'coins__icon', text: '◆' }),
      h('span', { text: String(pack.cost) }),
    ),
  );
}

/** Full-screen reveal sequence. Click or press space to flip the next card. */
function revealOverlay(result: PackResult, onDone: () => void): HTMLElement {
  let index = 0;
  const shown: HTMLElement[] = [];

  const row = h('div', { class: 'reveal__row' });
  const hint = h('p', { class: 'reveal__hint', text: 'Click to reveal' });
  const actions = h('div', { class: 'reveal__actions' });

  const overlay = h(
    'div',
    { class: 'reveal' },
    h(
      'div',
      { class: 'reveal__inner' },
      h('h2', { class: 'reveal__title', text: result.pack.name }),
      result.pityTriggered ? h('p', { class: 'reveal__pity', text: 'The vault owed you a Legendary.' }) : null,
      row,
      hint,
      actions,
    ),
  );

  function finish(): void {
    hint.remove();
    clear(actions);
    if (result.coinsBack > 0) {
      actions.appendChild(
        h('p', { class: 'reveal__refund', text: `+${result.coinsBack} coins from maxed duplicates` }),
      );
    }
    actions.appendChild(button('Continue', onDone, 'btn btn--primary'));
  }

  function revealNext(): void {
    if (index >= result.pulls.length) {
      if (!actions.firstChild) finish();
      return;
    }
    const pull = result.pulls[index++];
    const card = getCard(pull.cardId);
    const badge = pull.isNew ? 'NEW' : pull.toLevel > pull.fromLevel ? `LV ${pull.toLevel}` : null;

    const el = h(
      'div',
      { class: `revealcard rarity-${pull.rarity}`, style: { '--rarity': RARITY_INFO[pull.rarity].color } as any },
      cardEl(card, { size: 'md', level: Math.max(1, pull.toLevel), badge, copies: store.copies(card.id) }),
      h('span', { class: 'revealcard__label', text: RARITY_INFO[pull.rarity].label }),
      pull.coins > 0 ? h('span', { class: 'revealcard__coins', text: `+${pull.coins} ◆` }) : null,
    );
    row.appendChild(el);
    shown.push(el);
    sfx(pull.rarity === 'legendary' ? 'legendary' : 'reveal');
    if (pull.rarity === 'legendary' || pull.rarity === 'epic') el.classList.add('is-big');

    if (index >= result.pulls.length) {
      hint.textContent = '';
      finish();
    } else {
      hint.textContent = `Click to reveal (${result.pulls.length - index} left)`;
    }
  }

  overlay.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    revealNext();
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      revealNext();
    }
  };
  window.addEventListener('keydown', onKey);
  (overlay as any)._cleanup = () => window.removeEventListener('keydown', onKey);

  sfx('packOpen');
  requestAnimationFrame(() => revealNext());
  return overlay;
}

export function createPacksScreen(): Screen {
  const grid = h('div', { class: 'packs__grid' });
  const el = h(
    'div',
    { class: 'screen packs' },
    topBar('Open Packs', { back: 'home' }),
    h('p', {
      class: 'packs__pity',
      text: `Legendary guarantee in ${Math.max(1, LEGENDARY_PITY - store.state.packsSinceLegendary)} more packs. Duplicates level cards up to ${MAX_LEVEL}.`,
    }),
    grid,
    h(
      'div',
      { class: 'packs__odds' },
      h('h4', { text: 'Base odds per card' }),
      h(
        'div',
        { class: 'odds' },
        ...(['common', 'rare', 'epic', 'legendary'] as const).map((r) => {
          const total = RARITY_INFO.common.weight + RARITY_INFO.rare.weight + RARITY_INFO.epic.weight + RARITY_INFO.legendary.weight;
          return h(
            'div',
            { class: `odds__row rarity-${r}` },
            h('span', { text: RARITY_INFO[r].label }),
            h('b', { text: `${((RARITY_INFO[r].weight / total) * 100).toFixed(1)}%` }),
          );
        }),
      ),
    ),
  );

  let overlay: HTMLElement | null = null;

  function rebuild(): void {
    clear(grid);
    for (const pack of PACKS) grid.appendChild(packTile(pack, onOpen));
  }

  function onOpen(pack: PackType): void {
    const result = openPack(pack.id);
    if (!result) {
      sfx('error');
      return;
    }
    overlay = revealOverlay(result, () => {
      (overlay as any)?._cleanup?.();
      overlay?.remove();
      overlay = null;
      rebuild();
    });
    el.appendChild(overlay);
  }

  rebuild();

  return {
    el,
    destroy() {
      (overlay as any)?._cleanup?.();
    },
  };
}
