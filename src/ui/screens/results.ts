import { getCardArtUrl } from '../../art/sprites';
import { h } from '../../core/dom';
import { opponentAt, opponentCount } from '../../data/opponents';
import { store } from '../../meta/store';
import { button, navigate, type Screen } from '../index';

export interface ResultParams {
  winner: 0 | 1 | null;
  opponentIndex: number;
  reward: number;
  firstClear: boolean;
  reason: 'core' | 'time';
  /** Core health fractions at the end, for the summary line. */
  cores: [number, number];
}

export function createResultsScreen(params: ResultParams): Screen {
  const opp = opponentAt(params.opponentIndex);
  const won = params.winner === 0;
  const draw = params.winner === null;
  const headline = won ? 'Victory' : draw ? 'Stalemate' : 'Defeat';
  const sub = won
    ? params.reason === 'core'
      ? `${opp.name}'s core is rubble.`
      : `Time ran out with your core in better shape.`
    : draw
      ? 'Both cores ended dead even.'
      : params.reason === 'core'
        ? 'Your core went down.'
        : 'Time ran out and you were behind.';

  const hasNext = params.opponentIndex + 1 < opponentCount(store.state.cleared);

  const el = h(
    'div',
    { class: `screen results ${won ? 'is-win' : draw ? 'is-draw' : 'is-loss'}` },
    h(
      'div',
      { class: 'results__card panel' },
      h('div', { class: 'results__art', style: { backgroundImage: `url(${getCardArtUrl(opp.deck[0], 260)})` } }),
      h('h1', { class: 'results__headline', text: headline }),
      h('p', { class: 'results__sub', text: sub }),
      h(
        'div',
        { class: 'results__bars' },
        bar('Your core', params.cores[0], '#5ec8ff'),
        bar(`${opp.name}'s core`, params.cores[1], '#ff6f5c'),
      ),
      h(
        'div',
        { class: 'results__reward' },
        h('span', { class: 'coins__icon', text: '◆' }),
        h('b', { text: `+${params.reward}` }),
        params.firstClear && won ? h('span', { class: 'results__first', text: 'First clear bonus' }) : null,
      ),
      h(
        'div',
        { class: 'results__actions' },
        button('Rematch', () => navigate('battle', { opponentIndex: params.opponentIndex }), 'btn'),
        won && hasNext
          ? button('Next opponent', () => navigate('battle', { opponentIndex: params.opponentIndex + 1 }), 'btn btn--primary')
          : button('Open packs', () => navigate('packs'), 'btn btn--primary'),
        button('Deck', () => navigate('deck'), 'btn btn--ghost'),
        button('Home', () => navigate('home'), 'btn btn--ghost'),
      ),
    ),
  );

  return { el };
}

function bar(label: string, frac: number, color: string): HTMLElement {
  return h(
    'div',
    { class: 'results__bar' },
    h('span', { text: label }),
    h('div', { class: 'results__track' }, h('i', { style: { width: `${Math.max(0, Math.min(1, frac)) * 100}%`, background: color } })),
    h('b', { text: `${Math.round(Math.max(0, frac) * 100)}%` }),
  );
}
