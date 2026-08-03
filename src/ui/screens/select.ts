import { getCardArtUrl } from '../../art/sprites';
import { h } from '../../core/dom';
import { getCard } from '../../data/cards';
import { OPPONENTS, opponentAt, opponentCount } from '../../data/opponents';
import { store } from '../../meta/store';
import { navigate, topBar, type Screen } from '../index';

export function createSelectScreen(): Screen {
  const cleared = store.state.cleared;
  const list = h('div', { class: 'select__list' });

  for (let i = 0; i < opponentCount(cleared); i++) {
    const opp = opponentAt(i);
    const locked = i > cleared + 1;
    const beaten = i <= cleared;
    const firstClear = !beaten;
    const reward = firstClear ? opp.reward + opp.repeatReward : opp.repeatReward;

    list.appendChild(
      h(
        'button',
        {
          class: `oppcard${locked ? ' is-locked' : ''}${beaten ? ' is-beaten' : ''}`,
          style: { '--accent': opp.accent } as any,
          attrs: { disabled: locked ? 'true' : null },
          on: { click: () => !locked && navigate('battle', { opponentIndex: i }) },
        },
        h(
          'div',
          { class: 'oppcard__head' },
          h('span', { class: 'oppcard__index', text: i < OPPONENTS.length ? `Stage ${i + 1}` : 'Gauntlet' }),
          beaten ? h('span', { class: 'oppcard__clear', text: '✔ cleared' }) : null,
        ),
        h('h3', { text: opp.name }),
        h('p', { class: 'oppcard__title', text: opp.title }),
        h('p', { class: 'oppcard__blurb', text: locked ? 'Locked — clear the previous stage.' : opp.blurb }),
        h(
          'div',
          { class: 'oppcard__deck' },
          ...[...new Set(opp.deck)].map((id) =>
            h('span', {
              class: 'oppcard__chip',
              style: { backgroundImage: `url(${getCardArtUrl(id, 120)})` },
              attrs: { title: getCard(id).name },
            }),
          ),
        ),
        h(
          'div',
          { class: 'oppcard__foot' },
          h('span', { text: `Core ${opp.coreHp}` }),
          h('span', { text: `Power ×${opp.skill.toFixed(2)}` }),
          h('span', { class: 'oppcard__reward', text: `◆ ${reward}` }),
        ),
      ),
    );
  }

  const deckStrip = h(
    'div',
    { class: 'select__deck' },
    h('span', { class: 'select__decklabel', text: 'Your deck' }),
    ...store.deck().map((id) =>
      h('span', {
        class: 'oppcard__chip',
        style: { backgroundImage: `url(${getCardArtUrl(id, 120)})` },
        attrs: { title: `${getCard(id).name} · Lv ${store.level(id)}` },
      }),
    ),
  );

  const el = h(
    'div',
    { class: 'screen select' },
    topBar('Choose your fight', { back: 'home' }),
    deckStrip,
    list,
  );

  return { el };
}
