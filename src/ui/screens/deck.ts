import { sfx } from '../../core/audio';
import { clear, h } from '../../core/dom';
import { CARD_LIST, DECK_SIZE, getCard } from '../../data/cards';
import { store } from '../../meta/store';
import { button, cardDetail, cardEl, topBar, type Screen } from '../index';

export function createDeckScreen(): Screen {
  let inspected: string | null = null;

  const slots = h('div', { class: 'deck__slots' });
  const pool = h('div', { class: 'cardgrid__row' });
  const summary = h('div', { class: 'deck__summary' });
  const detail = h('aside', { class: 'panel deck__detail' });
  const warning = h('p', { class: 'deck__warning' });

  function renderDetail(): void {
    clear(detail);
    if (!inspected) {
      detail.appendChild(h('p', { class: 'note', text: 'Select a card to inspect its stats and ability.' }));
      return;
    }
    detail.appendChild(cardDetail(getCard(inspected), Math.max(1, store.level(inspected))));
  }

  function render(): void {
    const deck = store.deck();

    clear(slots);
    for (let i = 0; i < DECK_SIZE; i++) {
      const id = deck[i];
      if (id) {
        slots.appendChild(
          cardEl(getCard(id), {
            size: 'sm',
            level: store.level(id),
            onClick: () => {
              store.toggleDeckCard(id);
              inspected = id;
              render();
              renderDetail();
            },
          }),
        );
      } else {
        slots.appendChild(h('div', { class: 'deck__empty', text: '+' }));
      }
    }

    clear(pool);
    for (const card of CARD_LIST) {
      const copies = store.copies(card.id);
      const inDeck = deck.includes(card.id);
      pool.appendChild(
        cardEl(card, {
          size: 'sm',
          level: Math.max(1, store.level(card.id)),
          copies,
          locked: copies === 0,
          dimmed: inDeck,
          badge: inDeck ? 'IN DECK' : null,
          onClick: () => {
            inspected = card.id;
            const res = store.toggleDeckCard(card.id);
            if (res === 'full' || res === 'locked') sfx('error');
            render();
            renderDetail();
          },
        }),
      );
    }

    const avg = deck.length ? deck.reduce((n, id) => n + getCard(id).cost, 0) / deck.length : 0;
    clear(summary);
    summary.appendChild(h('div', {}, h('b', { text: `${deck.length}/${DECK_SIZE}` }), h('span', { text: 'cards' })));
    summary.appendChild(h('div', {}, h('b', { text: avg.toFixed(1) }), h('span', { text: 'avg energy' })));
    summary.appendChild(
      h('div', {}, h('b', { text: String(deck.filter((id) => getCard(id).stats.flying).length) }), h('span', { text: 'flyers' })),
    );
    summary.appendChild(
      h(
        'div',
        {},
        h('b', { text: String(deck.filter((id) => getCard(id).stats.attackType === 'projectile').length) }),
        h('span', { text: 'ranged' }),
      ),
    );

    warning.textContent = store.deckIsLegal()
      ? ''
      : `Pick ${DECK_SIZE - deck.length} more card${DECK_SIZE - deck.length === 1 ? '' : 's'} before battling.`;
  }

  render();
  renderDetail();

  const el = h(
    'div',
    { class: 'screen deck' },
    topBar('Deck', {
      back: 'home',
      right: [
        button(
          'Auto-fill',
          () => {
            store.autoDeck();
            render();
          },
          'btn btn--ghost',
        ),
      ],
    }),
    h(
      'div',
      { class: 'deck__body' },
      h(
        'div',
        { class: 'deck__main' },
        h('h2', { class: 'section', text: 'Your deck' }),
        slots,
        summary,
        warning,
        h('h2', { class: 'section', text: 'Collection' }),
        pool,
      ),
      detail,
    ),
  );

  return { el };
}
