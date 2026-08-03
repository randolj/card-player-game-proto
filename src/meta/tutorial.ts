import { handOf, releaseCommander, thawAll } from '../battle/battle';
import type { BattleState } from '../battle/types';
import { getAbility, getCard } from '../data/cards';

export interface TutorialCtx {
  state: BattleState;
  /** Seconds the player has actually held a movement key while driving a troop. */
  movedTime: number;
  /** Seconds spent on the current step. */
  stepTime: number;
}

export interface TutorialStep {
  id: string;
  title: string;
  text: (ctx: TutorialCtx) => string;
  /** Key caps shown under the instruction. */
  keys?: string[];
  /** Advance after this many seconds even if `done` never fires. */
  auto?: number;
  done: (ctx: TutorialCtx) => boolean;
  /** Runs once when the step becomes active. */
  onEnter?: (ctx: TutorialCtx) => void;
}

function firstHandCard(c: TutorialCtx): string {
  return getCard(handOf(c.state.commanders[0])[0] ?? 'goblin').name;
}

function drivenCard(c: TutorialCtx) {
  const u = c.state.units.find((x) => x.alive && x.controlled);
  return u ? getCard(u.cardId) : null;
}

function aliveAllies(c: TutorialCtx): number {
  return c.state.units.filter((u) => u.alive && u.team === 0).length;
}

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'deploy',
    title: 'Put something on the field',
    text: (c) => `Press 1 to pick up your ${firstHandCard(c)}, then click anywhere inside the glowing zone to drop it in.`,
    keys: ['1', 'Left click'],
    done: (c) => c.state.telemetry.playerDeploys >= 1,
  },
  {
    id: 'move',
    title: 'You are the troop now',
    text: () => 'You dropped straight into it. Walk it around — the camera follows whoever you are driving.',
    keys: ['W', 'A', 'S', 'D'],
    done: (c) => c.movedTime >= 1.1,
  },
  {
    id: 'attack',
    title: 'Take a swing',
    text: () => 'Aim with the mouse, hold left click to attack. Vex left three recruits standing there. They will not hit back yet.',
    keys: ['Mouse', 'Left click'],
    done: (c) => c.state.telemetry.playerAttacks >= 4,
  },
  {
    id: 'ability',
    title: 'Use its ability',
    text: (c) => {
      const card = drivenCard(c);
      return card
        ? `Every card has one. Yours is ${getAbility(card).name} — ${getAbility(card).description}`
        : 'Every card has an ability of its own. Fire it.';
    },
    keys: ['Space', 'Right click'],
    done: (c) => c.state.telemetry.playerAbilities >= 1,
  },
  {
    id: 'deploy2',
    title: 'Bring a friend',
    text: () => 'Energy refills on its own, and every card costs some. Spend a little on a second troop.',
    keys: ['1', '2', '3', '4'],
    done: (c) => aliveAllies(c) >= 2,
  },
  {
    id: 'switch',
    title: 'Jump between them',
    text: () => 'This is the whole trick: hop into whichever troop the fight needs. Hold Shift to cycle backwards, or click a portrait.',
    keys: ['Tab', 'Q'],
    done: (c) => c.state.telemetry.switches >= 1,
  },
  {
    id: 'idle',
    title: 'The rest keep fighting',
    text: () => 'Troops you are not driving advance and attack on their own, at slightly reduced damage. Settings can make them hold position instead — or freeze completely.',
    auto: 7,
    done: () => false,
  },
  {
    id: 'finish',
    title: 'Break his core',
    text: () => 'Vex is awake now and will start deploying. Drop his core and the sparring is over.',
    done: (c) => !!c.state.result,
    onEnter: (c) => {
      thawAll(c.state);
      releaseCommander(c.state, 1);
    },
  },
];

/** Seconds the tick and check mark linger before the next step slides in. */
const CELEBRATE = 0.95;

export class Tutorial {
  index = 0;
  movedTime = 0;
  stepTime = 0;
  celebrate = 0;
  finished = false;

  constructor(private state: BattleState) {}

  get step(): TutorialStep | null {
    return TUTORIAL_STEPS[this.index] ?? null;
  }

  get ctx(): TutorialCtx {
    return { state: this.state, movedTime: this.movedTime, stepTime: this.stepTime };
  }

  /** True while the current step's success state should be shown. */
  get celebrating(): boolean {
    return this.celebrate > 0;
  }

  /** The deploy zone stays lit until they have placed their first troop. */
  get wantsZoneHighlight(): boolean {
    return this.step?.id === 'deploy';
  }

  /**
   * Advances the drill. Returns true when the panel content changed and should
   * be re-rendered.
   */
  update(dt: number, moving: boolean): boolean {
    if (this.finished) return false;
    this.stepTime += dt;
    if (moving && this.state.units.some((u) => u.alive && u.controlled)) this.movedTime += dt;

    if (this.celebrate > 0) {
      this.celebrate -= dt;
      if (this.celebrate > 0) return false;
      this.advance();
      return true;
    }

    const step = this.step;
    if (!step) {
      this.finished = true;
      return true;
    }
    const ctx = this.ctx;
    if (step.done(ctx) || (step.auto !== undefined && this.stepTime >= step.auto)) {
      this.celebrate = CELEBRATE;
      return true;
    }
    return false;
  }

  private advance(): void {
    this.index++;
    this.stepTime = 0;
    const next = this.step;
    if (!next) {
      this.finished = true;
      return;
    }
    next.onEnter?.(this.ctx);
  }

  /** Jumps straight to the fight — used by the Skip button. */
  skipToFight(): void {
    if (this.finished) return;
    const last = TUTORIAL_STEPS.length - 1;
    if (this.index >= last) return;
    this.index = last;
    this.stepTime = 0;
    this.celebrate = 0;
    TUTORIAL_STEPS[last].onEnter?.(this.ctx);
  }
}
