import { getCardArtUrl } from '../../art/sprites';
import {
  canDeployAt,
  controllableUnits,
  controlledUnit,
  createBattle,
  deployCard,
  handOf,
  nextCard,
  setControl,
  spawnUnit,
  stepBattle,
  switchControl,
  type ControlFrame,
} from '../../battle/battle';
import { BattleInput } from '../../battle/input';
import { HAND_SIZE, type BattleState } from '../../battle/types';
import { sfx } from '../../core/audio';
import { clear, h } from '../../core/dom';
import { clamp, formatTime } from '../../core/math';
import { getCard } from '../../data/cards';
import { opponentAt, TUTORIAL_OPPONENT } from '../../data/opponents';
import { store, type InactiveMode } from '../../meta/store';
import { Tutorial, TUTORIAL_STEPS } from '../../meta/tutorial';
import { Camera } from '../../render/camera';
import { drawMinimap, render } from '../../render/renderer';
import { navigate, type Screen } from '../index';

const PHYSICS_STEP = 1 / 60;
/** Most portraits the squad bar will show before collapsing into a "+N" chip. */
const SQUAD_LIMIT = 8;
const TUTORIAL_TOTAL = TUTORIAL_STEPS.length;
const MODE_LABELS: Record<InactiveMode, string> = {
  ai: 'Fight on',
  guard: 'Hold ground',
  statue: 'Statues',
};

export interface BattleParams {
  opponentIndex?: number;
  /** Runs the coached training battle against Drillmaster Vex instead of the ladder. */
  tutorial?: boolean;
}

/** Where the frozen recruits stand during the drill — just past the halfway line. */
const DUMMY_SPOTS: Array<[number, number]> = [
  [930, 400],
  [975, 500],
  [930, 600],
];

export function createBattleScreen(params: BattleParams): Screen {
  const isTutorial = params.tutorial === true;
  const opponentIndex = isTutorial ? -1 : (params.opponentIndex ?? 0);
  const opponent = isTutorial ? TUTORIAL_OPPONENT : opponentAt(opponentIndex);

  const levels: Record<string, number> = {};
  for (const id of store.deck()) levels[id] = store.level(id);

  const state: BattleState = createBattle({
    playerDeck: store.deck(),
    playerLevels: levels,
    opponent,
    opponentIndex,
    // The drill needs no clock, a predictable hand, and a trainer who waits.
    duration: isTutorial ? 60 * 60 : undefined,
    orderedHand: isTutorial,
    holdEnemyCommander: isTutorial,
    settings: {
      inactiveMode: store.state.settings.inactiveMode,
      inactiveEfficiency: store.state.settings.inactiveEfficiency,
      damageNumbers: store.state.settings.damageNumbers,
      // Forced on for training, otherwise "you are the troop now" makes no sense.
      autoControlOnDeploy: isTutorial ? true : store.state.settings.autoControlOnDeploy,
    },
  });

  const tutorial = isTutorial ? new Tutorial(state) : null;
  if (isTutorial) {
    for (const [x, y] of DUMMY_SPOTS) {
      const dummy = spawnUnit(state, 1, 'goblin', 1, x, y);
      dummy.frozen = true;
    }
  }

  // --- DOM ------------------------------------------------------------------

  const canvas = h('canvas', { class: 'battle__canvas', attrs: { tabindex: '0' } });
  const minimap = h('canvas', { class: 'hud__minimap', attrs: { width: '176', height: '100' } });

  const timerEl = h('b', { class: 'hud__timer', text: '3:00' });
  const coreYou = h('i');
  const coreFoe = h('i');
  const coreYouTxt = h('span', { class: 'hud__corenum' });
  const coreFoeTxt = h('span', { class: 'hud__corenum' });

  const energyFill = h('i');
  const energyPips = h('div', { class: 'hud__pips' });
  for (let i = 0; i < 10; i++) energyPips.appendChild(h('span'));
  const energyText = h('b', { class: 'hud__energynum', text: '5' });

  const handEl = h('div', { class: 'hud__hand' });
  const nextEl = h('div', { class: 'hud__next' });
  const squadEl = h('div', { class: 'hud__squad' });
  const toastEl = h('div', { class: 'hud__toasts' });
  const bannerEl = h('div', { class: 'hud__banner' });
  const abilityEl = h('div', { class: 'hud__ability' });

  const pauseEl = h('div', { class: 'overlay is-hidden' });
  const coachEl = h('div', { class: 'coach' });

  const el = h(
    'div',
    { class: 'screen battle' },
    canvas,
    h(
      'div',
      { class: 'hud' },
      h(
        'div',
        { class: 'hud__top' },
        h('div', { class: 'hud__core hud__core--you' }, h('span', { text: 'You' }), h('div', { class: 'hud__coretrack' }, coreYou), coreYouTxt),
        h('div', { class: 'hud__clock' }, timerEl, h('span', { class: 'hud__stage', text: `${opponent.name} ${opponent.title}` })),
        h('div', { class: 'hud__core hud__core--foe' }, h('span', { text: opponent.name }), h('div', { class: 'hud__coretrack' }, coreFoe), coreFoeTxt),
      ),
      bannerEl,
      isTutorial ? coachEl : null,
      h('div', { class: 'hud__left' }, minimap, squadEl),
      h(
        'div',
        { class: 'hud__bottom' },
        abilityEl,
        h(
          'div',
          { class: 'hud__energy' },
          h('div', { class: 'hud__energytrack' }, energyFill, energyPips),
          energyText,
        ),
        h('div', { class: 'hud__cards' }, handEl, nextEl),
      ),
      toastEl,
      h('button', {
        class: 'hud__pause',
        text: '⏸',
        attrs: { tabindex: '-1', title: 'Pause (Esc)' },
        on: { click: () => togglePause(true) },
      }),
    ),
    pauseEl,
  );

  // --- state ----------------------------------------------------------------

  const input = new BattleInput();
  const cam = new Camera(800, 600);
  const ctx = canvas.getContext('2d')!;
  let armed: number | null = null;
  let paused = false;
  let resolved = false;
  let raf = 0;
  let last = performance.now();
  let acc = 0;
  let handSignature = '';
  let squadSignature = '';
  let bannerTimer = 0;
  let finishTimer = -1;

  function toast(text: string, tone = ''): void {
    const t = h('div', { class: `toast ${tone}`, text });
    toastEl.appendChild(t);
    setTimeout(() => t.classList.add('is-out'), 1200);
    setTimeout(() => t.remove(), 1700);
    while (toastEl.childElementCount > 4) toastEl.firstElementChild?.remove();
  }

  function banner(text: string, ms = 1100): void {
    bannerEl.textContent = text;
    bannerEl.classList.add('is-on');
    bannerTimer = ms / 1000;
  }

  // --- sizing ---------------------------------------------------------------

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    cam.resize(rect.width, rect.height);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  // --- hand / squad HUD -----------------------------------------------------

  function armCard(i: number): void {
    const hand = handOf(state.commanders[0]);
    if (!hand[i]) return;
    armed = armed === i ? null : i;
    renderHand();
  }

  function renderHand(): void {
    const c = state.commanders[0];
    const hand = handOf(c);
    const sig = hand.join(',');
    if (sig !== handSignature) {
      handSignature = sig;
      clear(handEl);
      hand.forEach((id, i) => {
        const card = getCard(id);
        handEl.appendChild(
          h(
            'button',
            {
              class: 'handcard',
              attrs: { tabindex: '-1', 'data-index': String(i), title: `${card.name} · ${card.cost} energy` },
              on: {
                click: (e: MouseEvent) => {
                  (e.currentTarget as HTMLElement).blur();
                  sfx('click');
                  armCard(i);
                },
              },
            },
            h('span', { class: 'handcard__art', style: { backgroundImage: `url(${getCardArtUrl(id, 160)})` } }),
            h('span', { class: 'handcard__cost', text: String(card.cost) }),
            h('span', { class: 'handcard__key', text: String(i + 1) }),
            h('span', { class: 'handcard__name', text: card.name }),
          ),
        );
      });
      clear(nextEl);
      const nid = nextCard(c);
      nextEl.appendChild(h('span', { class: 'hud__nextlabel', text: 'Next' }));
      nextEl.appendChild(
        h('span', { class: 'hud__nextart', style: { backgroundImage: `url(${getCardArtUrl(nid, 120)})` } }),
      );
    }

    Array.from(handEl.children).forEach((node, i) => {
      const id = hand[i];
      if (!id) return;
      const affordable = c.energy >= getCard(id).cost;
      node.classList.toggle('is-poor', !affordable);
      node.classList.toggle('is-armed', armed === i);
    });
  }

  function renderSquad(): void {
    const all = controllableUnits(state);
    // Keep the bar readable in a big push: the troop you drive, then the newest.
    const units =
      all.length <= SQUAD_LIMIT
        ? all
        : [
            ...all.filter((u) => u.controlled),
            ...all.filter((u) => !u.controlled).slice(-(SQUAD_LIMIT - all.filter((u) => u.controlled).length)),
          ].sort((a, b) => a.id - b.id);
    const overflow = all.length - units.length;
    const sig = units.map((u) => u.id).join(',') + `|${overflow}`;
    if (sig !== squadSignature) {
      squadSignature = sig;
      clear(squadEl);
      for (const u of units) {
        squadEl.appendChild(
          h(
            'button',
            {
              class: 'squadchip',
              attrs: { tabindex: '-1', 'data-id': String(u.id), title: getCard(u.cardId).name },
              on: {
                click: (e: MouseEvent) => {
                  (e.currentTarget as HTMLElement).blur();
                  setControl(state, u.id);
                },
              },
            },
            h('span', { class: 'squadchip__art', style: { backgroundImage: `url(${getCardArtUrl(u.cardId, 120)})` } }),
            h('span', { class: 'squadchip__hp' }, h('i')),
          ),
        );
      }
      if (units.length === 0) {
        squadEl.appendChild(h('div', { class: 'squadchip__empty', text: 'No troops on the field' }));
      } else if (overflow > 0) {
        squadEl.appendChild(h('div', { class: 'squadchip squadchip--more', text: `+${overflow}` }));
      }
    }

    for (const node of Array.from(squadEl.children)) {
      const id = Number((node as HTMLElement).dataset.id);
      const u = units.find((x) => x.id === id);
      if (!u) continue;
      node.classList.toggle('is-active', u.controlled);
      const fill = node.querySelector('.squadchip__hp i') as HTMLElement | null;
      if (fill) fill.style.width = `${clamp(u.hp / u.maxHp, 0, 1) * 100}%`;
    }
  }

  function renderCoach(): void {
    if (!tutorial) return;
    clear(coachEl);
    if (tutorial.finished || !tutorial.step) {
      coachEl.classList.remove('is-on');
      return;
    }
    const step = tutorial.step;
    const ctx = tutorial.ctx;
    const done = tutorial.celebrating;
    coachEl.classList.add('is-on');
    coachEl.classList.toggle('is-done', done);
    coachEl.appendChild(
      h(
        'div',
        { class: 'coach__card' },
        h(
          'div',
          { class: 'coach__head' },
          h('span', { class: 'coach__count', text: `Step ${tutorial.index + 1} of ${TUTORIAL_TOTAL}` }),
          h('span', { class: 'coach__tick', text: done ? '✔' : '' }),
        ),
        h('h3', { class: 'coach__title', text: done ? 'Nice.' : step.title }),
        h('p', { class: 'coach__text', text: done ? '' : step.text(ctx) }),
        step.keys && !done
          ? h('div', { class: 'coach__keys' }, ...step.keys.map((k) => h('kbd', { text: k })))
          : null,
        h('button', {
          class: 'coach__skip',
          text: 'Skip training',
          attrs: { tabindex: '-1' },
          on: {
            click: (e: MouseEvent) => {
              (e.currentTarget as HTMLElement).blur();
              sfx('click');
              tutorial.skipToFight();
              renderCoach();
            },
          },
        }),
      ),
    );
  }

  function renderHud(): void {
    const c = state.commanders[0];
    if (isTutorial) {
      timerEl.textContent = 'Training';
      timerEl.classList.add('is-training');
    } else {
      timerEl.textContent = state.phase === 'countdown' ? '—' : formatTime(state.duration - state.time);
      timerEl.classList.toggle('is-urgent', state.duration - state.time < 30 && state.phase === 'playing');
    }

    const f0 = clamp(state.cores[0].hp / state.cores[0].maxHp, 0, 1);
    const f1 = clamp(state.cores[1].hp / state.cores[1].maxHp, 0, 1);
    coreYou.style.width = `${f0 * 100}%`;
    coreFoe.style.width = `${f1 * 100}%`;
    coreYouTxt.textContent = String(Math.ceil(state.cores[0].hp));
    coreFoeTxt.textContent = String(Math.ceil(state.cores[1].hp));

    energyFill.style.width = `${(c.energy / c.maxEnergy) * 100}%`;
    energyText.textContent = String(Math.floor(c.energy));
    Array.from(energyPips.children).forEach((pip, i) => pip.classList.toggle('is-on', i < Math.floor(c.energy)));

    renderHand();
    renderSquad();

    const u = controlledUnit(state);
    clear(abilityEl);
    if (u) {
      const card = getCard(u.cardId);
      const ready = u.abilityTimer <= 0;
      const pct = ready ? 0 : (u.abilityTimer / u.abilityCooldown) * 100;
      abilityEl.appendChild(
        h(
          'div',
          { class: `abilitychip${ready ? ' is-ready' : ''}` },
          h('i', { style: { height: `${pct}%` } }),
          h('span', { class: 'abilitychip__key', text: 'SPACE' }),
          h('span', { class: 'abilitychip__name', text: ready ? card.name : `${u.abilityTimer.toFixed(1)}s` }),
        ),
      );
    } else {
      abilityEl.appendChild(h('div', { class: 'abilitychip is-empty' }, h('span', { class: 'abilitychip__name', text: 'No troop' })));
    }
  }

  // --- pause ----------------------------------------------------------------

  function buildPause(): void {
    clear(pauseEl);
    pauseEl.appendChild(
      h(
        'div',
        { class: 'overlay__card panel' },
        h('h2', { text: 'Paused' }),
        h('p', { class: 'note', text: 'Idle troop behaviour' }),
        h(
          'div',
          { class: 'segmented' },
          ...(['ai', 'guard', 'statue'] as InactiveMode[]).map((m) =>
            h('button', {
              class: `segmented__btn${state.settings.inactiveMode === m ? ' is-on' : ''}`,
              text: MODE_LABELS[m],
              on: {
                click: () => {
                  state.settings.inactiveMode = m;
                  store.updateSettings({ inactiveMode: m });
                  buildPause();
                },
              },
            }),
          ),
        ),
        h(
          'dl',
          { class: 'keys keys--compact' },
          ...[
            ['W A S D', 'Move'],
            ['Left click', 'Attack'],
            ['Space / right click', 'Ability'],
            ['Tab / Q', 'Switch troop'],
            ['1 – 4', 'Arm a card, then click the field'],
          ].flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]),
        ),
        h(
          'div',
          { class: 'overlay__actions' },
          h('button', { class: 'btn btn--primary', text: 'Resume', on: { click: () => togglePause(false) } }),
          isTutorial
            ? h('button', {
                class: 'btn btn--ghost',
                text: 'Restart drill',
                on: { click: () => navigate('battle', { tutorial: true }) },
              })
            : h('button', { class: 'btn btn--ghost', text: 'Forfeit', on: { click: () => navigate('select') } }),
        ),
      ),
    );
  }

  function togglePause(on: boolean): void {
    paused = on;
    pauseEl.classList.toggle('is-hidden', !on);
    if (on) buildPause();
    sfx('click');
  }

  // --- events ---------------------------------------------------------------

  function drainEvents(): void {
    let hits = 0;
    for (const e of state.events) {
      if (e === 'hit') {
        if (hits++ > 1) continue;
      }
      sfx(e === 'coreHit' ? 'crit' : e);
    }
    state.events.length = 0;
  }

  function handleDiscreteInput(): void {
    if (input.takePress('Escape')) {
      if (armed !== null) {
        armed = null;
        renderHand();
      } else {
        togglePause(!paused);
      }
    }
    if (paused || state.phase === 'over') return;

    if (input.takePress('Tab') || input.takePress('KeyQ')) {
      if (!switchControl(state, input.shift ? -1 : 1)) toast('No other troop to switch to');
      else {
        const u = controlledUnit(state);
        if (u) banner(`Now driving ${getCard(u.cardId).name}`, 800);
      }
    }

    for (let i = 0; i < HAND_SIZE; i++) {
      if (input.takePress(`Digit${i + 1}`)) armCard(i);
    }

    if (input.rightClicked && armed !== null) {
      armed = null;
      renderHand();
      return;
    }

    if (input.mouseClicked && armed !== null) {
      const w = cam.screenToWorld(input.mouseX, input.mouseY);
      const res = deployCard(state, 0, armed, w.x, w.y);
      if (res.ok) {
        armed = null;
        handSignature = '';
        renderHand();
      } else {
        sfx('error');
        toast(
          res.reason === 'energy'
            ? 'Not enough energy'
            : res.reason === 'placement'
              ? 'Deploy inside your own half'
              : 'Cannot deploy yet',
          'is-bad',
        );
      }
    }
  }

  // --- finish ---------------------------------------------------------------

  function finish(): void {
    const winner = state.result?.winner ?? null;
    const reason = state.result?.reason ?? 'time';

    if (isTutorial) {
      // Training always concludes the intro, win or lose — nobody should be
      // trapped in the tutorial by a bad round.
      store.completeIntro(TUTORIAL_OPPONENT.reward);
      navigate('results', {
        winner,
        opponentIndex: -1,
        reward: TUTORIAL_OPPONENT.reward,
        firstClear: false,
        reason,
        tutorial: true,
        cores: [
          clamp(state.cores[0].hp / state.cores[0].maxHp, 0, 1),
          clamp(state.cores[1].hp / state.cores[1].maxHp, 0, 1),
        ],
      });
      return;
    }

    const firstClear = winner === 0 && store.state.cleared < opponentIndex;
    const reward =
      winner === 0
        ? firstClear
          ? opponent.reward + opponent.repeatReward
          : opponent.repeatReward
        : winner === null
          ? Math.round(opponent.repeatReward * 0.5)
          : Math.round(opponent.repeatReward * 0.25);

    if (winner === 0) store.recordResult(true, opponentIndex, reward);
    else if (winner === 1) store.recordResult(false, opponentIndex, reward);
    else {
      store.addCoins(reward);
      store.commit();
    }

    navigate('results', {
      winner,
      opponentIndex,
      reward,
      firstClear,
      reason,
      cores: [
        clamp(state.cores[0].hp / state.cores[0].maxHp, 0, 1),
        clamp(state.cores[1].hp / state.cores[1].maxHp, 0, 1),
      ],
    });
  }

  // --- loop -----------------------------------------------------------------

  function tick(now: number): void {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    handleDiscreteInput();

    let moving = false;
    if (!paused) {
      const move = input.moveVector();
      moving = move.x !== 0 || move.y !== 0;
      const world = cam.screenToWorld(input.mouseX, input.mouseY);
      let ability = input.takePress('Space') || (input.rightClicked && armed === null);
      const frame: ControlFrame = {
        moveX: move.x,
        moveY: move.y,
        aimX: world.x,
        aimY: world.y,
        attack: input.mouseDown && armed === null,
        ability,
      };

      acc += dt;
      let steps = 0;
      while (acc >= PHYSICS_STEP && steps < 6) {
        stepBattle(state, PHYSICS_STEP, frame);
        frame.ability = false;
        ability = false;
        acc -= PHYSICS_STEP;
        steps++;
      }
      if (steps >= 6) acc = 0;

      if (!store.state.settings.screenShake) state.shake = 0;
      drainEvents();
      if (tutorial && tutorial.update(dt, moving)) {
        if (tutorial.celebrating) sfx('reveal');
        renderCoach();
      }
    }
    input.endFrame();

    cam.update(state, paused ? 0 : dt);

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const view = { w: canvas.width / dpr, h: canvas.height / dpr };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cursor = input.mouseInside ? cam.screenToWorld(input.mouseX, input.mouseY) : null;
    const armedId = armed !== null ? handOf(state.commanders[0])[armed] : null;
    render(ctx, state, cam, view, {
      armedCard: armedId ?? null,
      cursor,
      canPlace: !!(armedId && cursor && canDeployAt(state, 0, cursor.x, cursor.y, getCard(armedId).stats.radius)),
      highlightZone: !!tutorial?.wantsZoneHighlight,
      now: now / 1000,
      paused,
    });

    const mctx = minimap.getContext('2d');
    if (mctx) drawMinimap(mctx, state, minimap.width, minimap.height);

    renderHud();

    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) bannerEl.classList.remove('is-on');
    }

    if (state.phase === 'countdown') {
      const n = Math.ceil(state.countdown - 0.4);
      bannerEl.textContent = n > 0 ? String(n) : 'FIGHT';
      bannerEl.classList.add('is-on');
      bannerTimer = 0.5;
    }

    if (state.result && !resolved) {
      resolved = true;
      banner(state.result.winner === 0 ? 'VICTORY' : state.result.winner === null ? 'DRAW' : 'DEFEAT', 2200);
      finishTimer = 1.9;
    }
    if (finishTimer > 0) {
      finishTimer -= dt;
      if (finishTimer <= 0) {
        finishTimer = -1;
        finish();
      }
    }
  }

  // --- boot -----------------------------------------------------------------

  if (import.meta.env.DEV) {
    // Dev handle for driving the simulation from the console without the render loop.
    (window as any).__battle = {
      state,
      tutorial,
      /** Advances the coached drill alongside `sim`, mirroring what the loop does. */
      coach: (dt: number, moving: boolean) => {
        if (tutorial?.update(dt, moving)) renderCoach();
        return tutorial ? { step: tutorial.step?.id ?? 'done', index: tutorial.index, finished: tutorial.finished } : null;
      },
      deploy: (i: number, x: number, y: number) => deployCard(state, 0, i, x, y),
      switchTo: (dir: 1 | -1) => switchControl(state, dir),
      /** Advance `seconds` of simulation at a fixed step. */
      sim(seconds: number, frame?: Partial<ControlFrame>) {
        const f: ControlFrame = {
          moveX: 0,
          moveY: 0,
          aimX: 0,
          aimY: 0,
          attack: false,
          ability: false,
          ...frame,
        };
        for (let t = 0; t < seconds; t += PHYSICS_STEP) stepBattle(state, PHYSICS_STEP, f);
        return {
          time: +state.time.toFixed(1),
          phase: state.phase,
          units: state.units.filter((u) => u.alive).map((u) => `${u.team}:${u.cardId}:${Math.round(u.hp)}`),
          cores: state.cores.map((c) => Math.round(c.hp)),
          energy: state.commanders.map((c) => +c.energy.toFixed(1)),
          result: state.result,
        };
      },
    };
  }

  renderCoach();
  input.attach(canvas);
  requestAnimationFrame(() => {
    resize();
    cam.snap();
    canvas.focus();
    raf = requestAnimationFrame(tick);
  });

  return {
    el,
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      input.detach();
    },
  };
}
