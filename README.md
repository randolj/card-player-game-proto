# Sigil & Sword

A collectible-card battler where you don't just *play* the cards — you deploy them onto an
arena and then take direct control of one of your troops, LEGO-Star-Wars style, hopping
between them mid-fight.

Zero art assets. Every creature is drawn in code, and the same drawing function paints both
the card portrait and the battle sprite, so a card always looks like the thing it summons.

```bash
npm install
npm run dev
```

## First launch

A brand-new save owns nothing. Instead of the menu you get:

1. **Recruit's Satchel** — a fixed starter pack, torn open and revealed one card at a time,
   ordered so it builds to the Stone Golem. Those six cards *are* your first deck; it's built
   for you.
2. **The sparring grounds** — a coached training battle against Drillmaster Vex. Three of his
   recruits stand frozen while an on-screen coach walks you through deploying, moving,
   attacking, using an ability, deploying a second troop, and switching between them. Once the
   drill is done the recruits unfreeze, Vex starts deploying, and you finish him off.

Both steps are skippable, and the training battle ends the intro whether you win or lose — you
can't get stuck in it. Wiping your save in Settings replays the whole thing.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Move the troop you control |
| Mouse | Aim |
| Left click | Attack — or place an armed card |
| Right click / `Space` | Ability |
| `Tab` / `Q` | Switch to your next troop (`Shift` to go back) |
| `1` – `4` | Arm a card from your hand, then click the field to deploy |
| `Esc` | Cancel the armed card, or pause |

You can also click a portrait in the squad bar to jump straight into that troop.

## How a match works

Two cores, one arena, three minutes. Energy regenerates continuously (and doubles after 70s).
Spend it to deploy cards from a rotating 4-card hand into your half of the field. Destroy the
enemy core, or be ahead on core health when time runs out.

The troop you are personally driving hits at **100%** of its damage. Everything else on your
side runs on AI and hits at **75%** by default — so switching to the right troop at the right
moment is the actual skill.

### Idle troops — the three modes

This was the open design question, so all three are shipped and switchable (Settings, or the
in-battle pause menu):

- **Fight on** *(default)* — idle troops advance and attack on their own. Best for pushing two
  fronts at once. Closest to how LEGO games handle your unplayed characters.
- **Hold ground** — they stay exactly where you left them but still swing at anything in reach.
  Good for building a wall in front of your core and going hunting yourself.
- **Statues** — they freeze completely until you take control. The hardest mode: every troop is
  dead weight until you're driving it, so you play far fewer, far bigger units.

`Idle damage` (40–100%) is a separate slider, so you can tune how much the mode matters.

## The roster

| Card | Rarity | Cost | Role | Ability |
| --- | --- | --- | --- | --- |
| Goblin Cutter | Common | 2 | Swarm melee | Frenzy — +70% move & attack speed |
| Kobold Slinger | Common | 3 | Ranged | Volley — 5-stone piercing spread |
| Fire Beetle | Common | 3 | Bruiser / bomb | Detonate — also triggers on death |
| Frost Sprite | Rare | 3 | Ranged control | Frost Nova — area slow |
| Dire Wolf | Rare | 4 | Assassin | Pounce — damaging leap |
| Stone Golem | Rare | 6 | Tank | Quake — area damage + knockback |
| Pyromancer | Epic | 5 | Ranged splash | Ember Nova — slow burning bloom |
| Griffin | Epic | 6 | Flying skirmisher | Dive — raking air dash |
| Ancient Treant | Legendary | 8 | Fortress | Rootgrasp — wide-area root |
| Elder Dragon | Legendary | 9 | Flying siege | Inferno Breath — 1.6s cone |

Flying units ignore terrain and don't jostle with ground troops, but everything can still shoot
and hit everything else.

## Collecting

Three pack tiers with published odds, a rarity floor on the last card, and a 22-pack Legendary
pity counter. Duplicates aren't dead weight — copies level a card up to Lv 5 (+42% HP and
damage), and copies of a maxed card refund coins. Decks are 6 cards; you fight through five
opponents, then an endless scaling Gauntlet.

Progress lives in `localStorage` under `sigil-and-sword/save`.

## Layout

```
src/
  core/       math, seeded RNG, DOM helpers, synthesised WebAudio SFX
  data/       card definitions, rarity tables, opponents
  art/        vector shape helpers + one draw function per creature
  meta/       save store, pack opening, collection/deck logic, tutorial steps
  battle/     simulation — types, combat, abilities, unit AI, commander AI, input
  render/     camera + canvas renderer (no DOM in the hot path)
  ui/         router, shared components, one module per screen
```

The simulation is deliberately free of rendering and DOM: `stepBattle(state, dt, controlFrame)`
is a pure-ish tick, which is why the whole match can be fast-forwarded headlessly. In dev,
`window.__battle` exposes `{ state, sim(seconds), deploy(handIndex, x, y), switchTo(dir) }` for
exactly that.

## Where the dials are

- **Card stats and abilities** — `src/data/cards.ts` (stats + ability id) and
  `src/battle/abilities.ts` (what the ability actually does, plus when the AI fires it).
- **Match pacing** — `src/battle/types.ts`: `MAX_ENERGY`, `BASE_REGEN`, `RAMP_AT`,
  `MATCH_DURATION`, `HAND_SIZE`.
- **Arena and deploy rules** — `src/battle/battle.ts`: `ARENA_W/H`, `makeObstacles`,
  `DEPLOY_SHARE`, core HP and turret stats.
- **Difficulty** — `src/data/opponents.ts`: each opponent's deck, core HP, `skill` (a multiplier
  on both HP and damage), and `aggression` (how much energy they bank before spending).
- **Pack odds and levelling** — `src/data/rarity.ts` and `src/meta/packs.ts`.
- **The intro** — `src/meta/tutorial.ts` holds the step list (text, key caps, and the condition
  that completes each one); `src/ui/screens/intro.ts` is the starter pack; `TUTORIAL_OPPONENT`
  in `src/data/opponents.ts` is Vex.
- **Camera framing** — `TARGET_VIEW_W` in `src/render/camera.ts`.

Adding a card means: a definition in `cards.ts`, a draw function in `art/creatures.ts` keyed by
the same id, and (if it needs one) an ability in `battle/abilities.ts`. Nothing else needs to
know about it.

## Balance notes

The ladder was tuned by fast-forwarding whole matches headlessly against a scripted player.
Stage 1 falls comfortably; stage 3 ends with the enemy core destroyed around t=95.
**Stage 5 is deliberately a wall** and a scripted player can't beat it — a human who switches
troops, spreads deployments away from Pyromancer splash, and defends their own core will do far
better, but it's the part of the curve most likely to need a pass once you've actually played
it. `skill`, `energyRate`, `coreHp`, and `aggression` in `src/data/opponents.ts` are the knobs.

Worth knowing: fixing the terrain-steering bug (units used to grind against rocks instead of
walking round them) sped **both** sides up noticeably, since offense on both sides had been
suppressed. Stage 1 went from t=85 to t=38 and stage 3 from a timeout win to a core kill, while
stage 5's stronger units now close much faster too. If the curve feels off, that change is the
most likely reason.

One judgement call worth flagging: idle troops deal **85%** damage by default rather than the
75% I first used. A 25% tax on your entire army while the opponent fights at full strength made
the core mechanic feel like a punishment for not micromanaging instead of a reward for driving
the right troop. The slider spans 40–100% if you want it swingier.
