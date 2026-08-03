import { sfx } from '../../core/audio';
import { h } from '../../core/dom';
import { store, type InactiveMode } from '../../meta/store';
import { navigate, topBar, type Screen } from '../index';

const MODES: Array<{ id: InactiveMode; label: string; blurb: string }> = [
  {
    id: 'ai',
    label: 'Fight on',
    blurb: 'Troops you are not driving advance and attack on their own. Best for pushing on two fronts.',
  },
  {
    id: 'guard',
    label: 'Hold ground',
    blurb: 'They stay exactly where you left them but still swing at anything in reach. Good for making walls.',
  },
  {
    id: 'statue',
    label: 'Statues',
    blurb: 'They freeze completely until you take control. Hardest mode — every troop is dead weight until you drive it.',
  },
];

function toggleRow(label: string, hint: string, value: boolean, onChange: (v: boolean) => void): HTMLElement {
  const input = h('input', { attrs: { type: 'checkbox', checked: value ? 'true' : null } });
  input.checked = value;
  input.addEventListener('change', () => {
    sfx('click');
    onChange(input.checked);
  });
  return h(
    'label',
    { class: 'setting' },
    h('div', {}, h('b', { text: label }), h('span', { text: hint })),
    input,
  );
}

function sliderRow(
  label: string,
  hint: string,
  value: number,
  min: number,
  max: number,
  step: number,
  format: (v: number) => string,
  onChange: (v: number) => void,
): HTMLElement {
  const out = h('i', { text: format(value) });
  const input = h('input', {
    attrs: { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value) },
  });
  input.addEventListener('input', () => {
    const v = Number(input.value);
    out.textContent = format(v);
    onChange(v);
  });
  return h(
    'label',
    { class: 'setting setting--slider' },
    h('div', {}, h('b', { text: label }), h('span', { text: hint })),
    h('div', { class: 'setting__slider' }, input, out),
  );
}

export function createSettingsScreen(): Screen {
  const s = store.state.settings;

  const modeBlurb = h('p', { class: 'segmented__blurb', text: MODES.find((m) => m.id === s.inactiveMode)!.blurb });
  const segmented = h(
    'div',
    { class: 'segmented' },
    ...MODES.map((m) =>
      h('button', {
        class: `segmented__btn${store.state.settings.inactiveMode === m.id ? ' is-on' : ''}`,
        text: m.label,
        on: {
          click: (e: MouseEvent) => {
            sfx('click');
            store.updateSettings({ inactiveMode: m.id });
            modeBlurb.textContent = m.blurb;
            const parent = (e.currentTarget as HTMLElement).parentElement!;
            for (const b of Array.from(parent.children)) b.classList.remove('is-on');
            (e.currentTarget as HTMLElement).classList.add('is-on');
          },
        },
      }),
    ),
  );

  const el = h(
    'div',
    { class: 'screen settings' },
    topBar('Settings', { back: 'home' }),
    h(
      'div',
      { class: 'settings__body' },
      h(
        'section',
        { class: 'panel' },
        h('h2', { class: 'section', text: 'Idle troops' }),
        h('p', {
          class: 'note',
          text: 'What the rest of your warband does while you are personally driving one of them.',
        }),
        segmented,
        modeBlurb,
        sliderRow(
          'Idle damage',
          'How hard troops hit when the AI is driving them, not you.',
          Math.round(s.inactiveEfficiency * 100),
          40,
          100,
          5,
          (v) => `${v}%`,
          (v) => store.updateSettings({ inactiveEfficiency: v / 100 }),
        ),
        toggleRow('Take control on deploy', 'Jump straight into a troop the moment you place it.', s.autoControlOnDeploy, (v) =>
          store.updateSettings({ autoControlOnDeploy: v }),
        ),
      ),
      h(
        'section',
        { class: 'panel' },
        h('h2', { class: 'section', text: 'Presentation' }),
        toggleRow('Damage numbers', 'Show numbers popping off everything you hit.', s.damageNumbers, (v) =>
          store.updateSettings({ damageNumbers: v }),
        ),
        toggleRow('Screen shake', 'Impacts rattle the camera.', s.screenShake, (v) => store.updateSettings({ screenShake: v })),
        toggleRow('Mute', 'Silence all sound.', s.muted, (v) => store.updateSettings({ muted: v })),
        sliderRow('Volume', '', Math.round(s.volume * 100), 0, 100, 5, (v) => `${v}%`, (v) =>
          store.updateSettings({ volume: v / 100 }),
        ),
      ),
      h(
        'section',
        { class: 'panel' },
        h('h2', { class: 'section', text: 'Controls' }),
        h(
          'dl',
          { class: 'keys' },
          ...[
            ['W A S D', 'Move the troop you control'],
            ['Mouse', 'Aim'],
            ['Left click', 'Attack (or place an armed card)'],
            ['Right click / Space', 'Ability'],
            ['Tab / Q', 'Switch to your next troop'],
            ['Shift + Tab', 'Switch backwards'],
            ['1 – 4', 'Arm a card from your hand'],
            ['Esc', 'Cancel card / pause'],
          ].flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]),
        ),
      ),
      h(
        'section',
        { class: 'panel panel--danger' },
        h('h2', { class: 'section', text: 'Danger zone' }),
        h('button', {
          class: 'btn btn--danger',
          text: 'Reset all progress',
          on: {
            click: () => {
              if (confirm('Wipe your collection, coins, and progress? This cannot be undone.')) {
                store.reset();
                // A wiped save owns nothing, so start over from the intro.
                navigate('intro');
              }
            },
          },
        }),
      ),
    ),
  );

  return { el };
}
