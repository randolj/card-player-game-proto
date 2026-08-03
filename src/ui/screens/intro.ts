import { getCardArtUrl } from '../../art/sprites';
import { sfx } from '../../core/audio';
import { clear, h, wait } from '../../core/dom';
import { getCard, STARTER_CARDS } from '../../data/cards';
import { RARITY_INFO } from '../../data/rarity';
import { store } from '../../meta/store';
import { button, cardEl, navigate, type Screen } from '../index';

export function createIntroScreen(): Screen {
  const stage = h('div', { class: 'intro__stage' });
  const el = h('div', { class: 'screen intro' }, stage);
  let cancelled = false;

  function skip(): void {
    store.grantStarter();
    store.completeIntro();
    navigate('home');
  }

  // --- 1. welcome -----------------------------------------------------------

  function showWelcome(): void {
    clear(stage);
    stage.appendChild(
      h(
        'div',
        { class: 'intro__welcome' },
        h('div', { class: 'intro__art', style: { backgroundImage: `url(${getCardArtUrl('griffin', 420)})` } }),
        h('h1', { class: 'intro__title', text: 'Sigil & Sword' }),
        h('p', {
          class: 'intro__lede',
          text: 'Every commander starts the same way: one pack, six cards, and somebody on the sparring ground waiting to be hit.',
        }),
        h('p', {
          class: 'intro__sub',
          text: 'You will not just play these cards. You will deploy them, then pick one up and fight in the line yourself.',
        }),
        h(
          'div',
          { class: 'intro__actions' },
          button('Open your first pack', showPack, 'btn btn--primary btn--big'),
          button('Skip the intro', skip, 'btn btn--ghost'),
        ),
      ),
    );
  }

  // --- 2. the starter pack --------------------------------------------------

  function showPack(): void {
    clear(stage);
    const row = h('div', { class: 'reveal__row' });
    const hint = h('p', { class: 'reveal__hint', text: 'Click the pack to tear it open' });
    const actions = h('div', { class: 'reveal__actions' });

    const pack = h(
      'button',
      { class: 'intro__pack', attrs: { 'aria-label': 'Open the starter pack' } },
      h('span', { class: 'intro__packseal', text: '✦' }),
    );

    stage.appendChild(
      h(
        'div',
        { class: 'intro__open' },
        h('h2', { class: 'reveal__title', text: 'Recruit’s Satchel' }),
        pack,
        row,
        hint,
        actions,
      ),
    );

    pack.addEventListener('click', () => {
      pack.classList.add('is-open');
      sfx('packOpen');
      void revealAll(pack, row, hint, actions);
    }, { once: true });
  }

  async function revealAll(
    pack: HTMLElement,
    row: HTMLElement,
    hint: HTMLElement,
    actions: HTMLElement,
  ): Promise<void> {
    const granted = store.grantStarter();
    await wait(360);
    if (cancelled) return;
    pack.remove();

    for (const id of granted) {
      if (cancelled) return;
      const card = getCard(id);
      row.appendChild(
        h(
          'div',
          { class: `revealcard rarity-${card.rarity}`, style: { '--rarity': RARITY_INFO[card.rarity].color } as any },
          cardEl(card, { size: 'md', level: 1, badge: 'NEW' }),
          h('span', { class: 'revealcard__label', text: RARITY_INFO[card.rarity].label }),
        ),
      );
      sfx(card.rarity === 'common' ? 'reveal' : 'legendary');
      hint.textContent = `${card.name} — ${card.role}`;
      await wait(520);
    }
    if (cancelled) return;

    hint.textContent = 'Six cards. That is exactly one deck, and it is already built for you.';
    actions.appendChild(
      button('To the sparring grounds', () => navigate('battle', { tutorial: true }), 'btn btn--primary btn--big'),
    );
    actions.appendChild(button('Skip the training', skip, 'btn btn--ghost'));
  }

  showWelcome();

  return {
    el,
    destroy() {
      cancelled = true;
    },
  };
}

/** Exposed so the tutorial battle can tell how many cards it is teaching with. */
export const STARTER_DECK_SIZE = STARTER_CARDS.length;
