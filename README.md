# Ash & Aether

A browser-playable roguelike deckbuilder combat prototype, written in TypeScript.

## Run

Install dependencies with `npm install`, then start the development server with `npm run dev`. Run `npm run lint` to check JavaScript/TypeScript, JSON data, and CSS. To create a production build, run `npm run build`; the output is written to `dist/`.

Merges to `main` deploy the production build to GitHub Pages at <https://GMHaswell.github.io/rld/>.

## Play

Play cards by clicking them, then choose **End turn** to let the enemy act and draw a fresh hand. Defeat all seven encounters to finish the run. Defeating a foe resets your turn — full energy, fresh hand — before the next encounter begins; **New run** starts over.

Each enemy telegraphs its **intent** — the exact move it will make next, with final numbers — so you can plan around its cycle.

After each non-final fight you enter a **reward**: choose one of three random cards to add to your deck (or **rest** to recover 12 HP instead), then choose one of three relics. You keep your relics for the rest of the run.

Click the **DRAW** or **DISCARD** counts under the hand to inspect the piles. When the run ends, a summary shows the turn count, damage dealt/taken, cards played, and relics carried.

## Foes

Seven foes guard the archive, each locked into a fixed cycle of moves (shown as its intent):

| Foe | Vitality | Move cycle |
| --- | --- | --- |
| ♞ The Hollow Knight | 30 | strike 4 → block 4 → strike 5 |
| ♝ Ash Crawler | 36 | block 6 → strike 5 → block 6 → strike 6 |
| ♟ Mirebound Brute | 48 | strike 7 → block 5 → strike 9 |
| ☤ Pale Serpent | 44 | strike 4 +Weak → block 4 → strike 6 +Weak → strike 5 |
| ♚ Gloom Warden | 56 | +2 strength → strike 6 → +2 strength → strike 8 |
| ♜ Dross Golem | 70 | block 8 → strike 9 → block 8 → strike 10 |
| ♛ The Inkbound Queen | 72 | strike 8 → +2 strength → strike 9 → strike 7 +Weak |

Foe statuses appear as chips under the enemy:

- **⬟ BLOCK** — the enemy gains block that absorbs your damage; it resets when the enemy starts its next turn, so a block move shields it through your whole following turn.
- **▲ STR** — strength, a permanent bonus to all of its attacks; it never wears off.
- **WEAK** — its attacks deal −2 damage per stack (cap 3); it loses one stack after each of its moves. *Rend* is how you inflict it.

The Serpent and the Queen can turn **Weak** on *you*: your attacks deal −2 damage per stack (cap 3), and it wears off one stack each time you end your turn. Watch the WEAK badge on your panel and burn it with cheap damage before it bites.

## Structure

- `src/data/` contains JSON definitions for cards, enemies, and relics.
- `src/model/` validates those definitions and creates the corresponding model instances.
- `src/game/` contains the game rules, state, reward flow, and run stats.
- `src/ui/` renders the game and wires browser interactions.

Each relic in `src/data/relics.json` declares a typed effect kind plus the triggers it listens to: `onAcquire`, `onTurnStart`, `onCardPlay`, `onEnemyDefeated`, `onDamageDealt`. The game fires a trigger at its moment — for example, `playCard()` fires `onCardPlay` — and procs every listening relic in the order the relics were acquired. Deck composition and reward pools are lists of card IDs in `src/data/cards.json`.

Card effects are parsed from each card's `description`; there is no separate effect definition to keep in sync. Each sentence must use a supported action form: `Deal N damage.`, `Gain N block.`, `Draw N card(s).`, `Heal N HP.`, `Gain N energy.`, or `Weaken the foe: its next attack deals N less damage.` Unsupported wording fails during startup with the card ID and unrecognized text.

## Cards

Starter deck:

- **Strike** — 1 energy, deal 6 damage.
- **Defend** — 1 energy, gain 5 block against the next attack.
- **Cinder Blow** — 2 energy, deal 14 damage.
- **Gather** — 0 energy, draw 1 card.

Rewards can also offer:

- **Jab** — 0 energy, deal 3 damage.
- **Shield Bash** — 1 energy, deal 3 damage, gain 4 block.
- **Vampiric Bolt** — 1 energy, deal 6 damage, heal 3 HP.
- **Ember Lance** — 2 energy, deal 11 damage.
- **Rend** — 1 energy, deal 5 damage, **weaken** the foe (its next attack deals 2 less damage).
- **Bulwark** — 1 energy, gain 7 block.
- **Meditate** — 1 energy, draw 2 cards.
- **Ember Ward** — 0 energy, gain 3 block.
- **Second Breath** — 1 energy, gain 1 energy, draw 1 card.

## Relics

- **Brass Chalice** — +1 max energy at the start of each turn.
- **Mirebloom Charm** — heal 10 HP after each victory.
- **Iron Pendant** — gain 3 block at the start of each turn.
- **Hollow Vessel** — +10 max health, and heal 10 HP.
- **Scribe's Quill** — your first skill each turn draws an extra card.
- **Ember Shard** — your attacks deal +2 damage.
- **Paper Clip** — whenever you play a card, deal 1 damage to a random enemy.
