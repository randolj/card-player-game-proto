import { clear, h } from '../../core/dom';
import { CARD_LIST, getCard } from '../../data/cards';
import { RARITIES, RARITY_INFO } from '../../data/rarity';
import { store } from '../../meta/store';
import { cardDetail, cardEl, levelPill, topBar, type Screen } from '../index';

export function createCollectionScreen(): Screen {
  let selected = CARD_LIST[0].id;

  const grid = h('div', { class: 'cardgrid' });
  const detail = h('aside', { class: 'panel collection__detail' });

  function renderDetail(): void {
    clear(detail);
    const card = getCard(selected);
    const copies = store.copies(selected);
    detail.appendChild(cardDetail(card, Math.max(1, store.level(selected))));
    detail.appendChild(levelPill(card, copies));
    if (copies === 0) {
      detail.appendChild(h('p', { class: 'note', text: 'Not in your collection yet — try a pack.' }));
    }
  }

  function renderGrid(): void {
    clear(grid);
    for (const rarity of RARITIES) {
      const cards = CARD_LIST.filter((c) => c.rarity === rarity);
      if (cards.length === 0) continue;
      grid.appendChild(
        h('div', { class: `cardgrid__head rarity-${rarity}` }, h('span', { text: RARITY_INFO[rarity].label }), h('i')),
      );
      const row = h('div', { class: 'cardgrid__row' });
      for (const card of cards) {
        const copies = store.copies(card.id);
        row.appendChild(
          cardEl(card, {
            size: 'md',
            level: Math.max(1, store.level(card.id)),
            copies,
            locked: copies === 0,
            selected: selected === card.id,
            showProgress: true,
            onClick: () => {
              selected = card.id;
              renderGrid();
              renderDetail();
            },
          }),
        );
      }
      grid.appendChild(row);
    }
  }

  renderGrid();
  renderDetail();

  const owned = store.ownedCount();
  const el = h(
    'div',
    { class: 'screen collection' },
    topBar(`Collection · ${owned}/${CARD_LIST.length}`, { back: 'home' }),
    h('div', { class: 'collection__body' }, grid, detail),
  );

  return { el };
}
