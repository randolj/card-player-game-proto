import { getCardArtUrl } from '../../art/sprites';
import { h } from '../../core/dom';
import { CARD_IDS, DECK_SIZE } from '../../data/cards';
import { store } from '../../meta/store';
import { coinPill } from '../components';
import { navigate, type Screen } from '../router';

function tile(icon: string, title: string, sub: string, to: string, disabled = false): HTMLElement {
  return h(
    'button',
    {
      class: `tile${disabled ? ' is-disabled' : ''}`,
      attrs: { disabled: disabled ? 'true' : null },
      on: { click: () => !disabled && navigate(to) },
    },
    h('span', { class: 'tile__icon', text: icon }),
    h('span', { class: 'tile__title', text: title }),
    h('span', { class: 'tile__sub', text: sub }),
  );
}

export function createHomeScreen(): Screen {
  const s = store.state;
  const owned = store.ownedCount();
  const legal = store.deckIsLegal();

  const el = h(
    'div',
    { class: 'screen home' },
    h('header', { class: 'topbar' }, h('div', { class: 'topbar__spacer' }), h('div', { class: 'topbar__right' }, coinPill())),
    h(
      'section',
      { class: 'home__hero' },
      h('div', { class: 'home__art', style: { backgroundImage: `url(${getCardArtUrl('dragon', 420)})` } }),
      h(
        'div',
        { class: 'home__copy' },
        h('h1', { class: 'home__title', text: 'Sigil & Sword' }),
        h('p', {
          class: 'home__tag',
          text: 'Collect a warband. Deploy it. Then pick up a sword and fight in it yourself.',
        }),
        h(
          'div',
          { class: 'home__stats' },
          h('div', {}, h('b', { text: String(s.wins) }), h('span', { text: 'wins' })),
          h('div', {}, h('b', { text: String(s.losses) }), h('span', { text: 'losses' })),
          h('div', {}, h('b', { text: `${owned}/${CARD_IDS.length}` }), h('span', { text: 'cards' })),
          h('div', {}, h('b', { text: String(s.packsOpened) }), h('span', { text: 'packs' })),
        ),
      ),
    ),
    h(
      'nav',
      { class: 'home__menu' },
      tile('⚔', 'Battle', legal ? 'Take the field' : `Deck needs ${DECK_SIZE} cards`, 'select', !legal),
      tile('✦', 'Open Packs', 'Spend coins, pull cards', 'packs'),
      tile('▦', 'Collection', `${owned} of ${CARD_IDS.length} discovered`, 'collection'),
      tile('☰', 'Deck', `${s.deck.length}/${DECK_SIZE} slots filled`, 'deck'),
      tile('⚙', 'Settings', 'Controls, audio, troop behaviour', 'settings'),
    ),
    h('footer', { class: 'home__foot', text: 'WASD to move · mouse to aim · Tab to switch troops' }),
  );

  return { el };
}
