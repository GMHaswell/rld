import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRelicPool, type Relic } from "../model/Relic.js";
import type { Game } from "./Game.js";
import { Game as GameClass } from "./Game.js";

// A 0.999 roll makes every shuffle a no-op, so reward offers come out in
// catalog order and these tests can rely on exactly which relics appear.
beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0.999);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function newGame(): Game {
  return new GameClass();
}

function relicById(id: string): Relic {
  const relic = createRelicPool().find(item => item.id === id);
  if (!relic) {
    throw new Error(`Missing relic "${id}".`);
  }
  return relic;
}

function handIndex(game: Game, cardId: string): number {
  return game.hand.findIndex(card => card.id === cardId);
}

/** Advances past the "choose your path" screen, keeping the queue's natural order. */
function passEncounter(game: Game): void {
  if (game.phase === "encounter") {
    game.chooseNextEncounter(0);
  }
}

/** Kills the current enemy, then claims the first reward relic with the given id. */
function claimRelic(game: Game, id: string): void {
  for (;;) {
    passEncounter(game);
    const reward = game.reward;
    if (!reward) {
      game.damageEnemy(9999);
      continue;
    }
    const index = reward.relics.findIndex(relic => relic.id === id);
    if (index === -1) {
      game.applyRewardCard(0);
      game.applyRewardRelic(0); // pass on this offer, on to the next fight
      continue;
    }
    game.applyRewardRelic(index);
    game.applyRewardCard(0);
    break;
  }
  passEncounter(game); // settle the choice so the next fight starts
}

describe("trigger routing", () => {
  it("procs each trigger on the relics that listen to it, in the order acquired", () => {
    const game = newGame();
    game.registerRelic(relicById("shard")); // Ember Shard: onDamageDealt
    game.registerRelic(relicById("pendant")); // Iron Pendant: onTurnStart
    game.registerRelic(relicById("paper_clip")); // Paper Clip: onCardPlay

    expect(game.damageEnemy(6)).toBe(8); // only the shard adjusts the hit
    expect(game.stats.damageDealt).toBe(8);

    game.endTurn();
    expect(game.health).toBe(56); // the enemy's attack still lands
    expect(game.block).toBe(3); // the pendant procs at turn start
    expect(game.energyLimit).toBe(3); // the shard and clip do not

    game.playCard(handIndex(game, "defend"));
    expect(game.enemy.health).toBe(30 - 8 - 1); // the shard doesn't boost the clip's chip
  });

  it("clears relic subscriptions when starting a new run", () => {
    const game = newGame();
    game.registerRelic(relicById("shard"));

    game.startNewRun();

    expect(game.damageEnemy(6)).toBe(6);
  });
});

describe("relic effects", () => {
  it("procs onAcquire when a relic is claimed from the reward", () => {
    const game = newGame();
    game.damageEnemy(9999);
    const reward = game.reward;
    expect(reward).not.toBeNull();
    expect(reward?.relics[0]?.id).toBe("chalice");

    game.applyRewardRelic(0);
    expect(game.hasRelic("chalice")).toBe(true);
    expect(game.energyLimit).toBe(4);
    expect(game.currentEnergy).toBe(3); // the limit grows; this turn's spend is untouched
  });

  it("does not offer a relic the player already owns", () => {
    const game = newGame();
    game.damageEnemy(9999);
    expect(game.reward?.relics.map(relic => relic.id)).toEqual(["chalice", "mirebloom", "pendant"]);
    game.applyRewardRelic(0);
    game.applyRewardCard(0);
    game.chooseNextEncounter(0);

    game.damageEnemy(9999);
    expect(game.reward?.relics.map(relic => relic.id)).toEqual(["mirebloom", "pendant", "vessel"]);
  });

  it("grows max health from the Hollow Vessel", () => {
    const game = newGame();
    claimRelic(game, "vessel");
    expect(game.maxHealth).toBe(70);
    expect(game.health).toBe(70);
  });

  it("grants block at the start of each player turn", () => {
    const game = newGame();
    claimRelic(game, "pendant");
    game.endTurn();
    expect(game.block).toBe(3);
  });

  it("draws once for the first skill of the turn", () => {
    const game = newGame();
    claimRelic(game, "quill");
    game.drawCards(game.drawPileCount); // the whole draw pile is in hand now

    const handBeforeAttack = game.hand.length;
    expect(game.playCard(handIndex(game, "heavy"))).toBe(true); // attacks draw nothing
    expect(game.hand).toHaveLength(handBeforeAttack - 1);

    const handBeforeFirstSkill = game.hand.length;
    expect(game.playCard(handIndex(game, "defend"))).toBe(true);
    expect(game.hand).toHaveLength(handBeforeFirstSkill); // the quill drew one back

    const handBeforeSecondSkill = game.hand.length;
    expect(game.playCard(handIndex(game, "defend"))).toBe(true);
    expect(game.hand).toHaveLength(handBeforeSecondSkill - 1); // only the first skill counts
  });

  it("adds its bonus to every hit", () => {
    const game = newGame();
    claimRelic(game, "shard");
    const dealtBefore = game.stats.damageDealt; // earlier 9999-kill claims already counted
    expect(game.damageEnemy(6)).toBe(8);
    expect(game.stats.damageDealt).toBe(dealtBefore + 8);
  });

  it("chips the enemy whenever a card is played", () => {
    const game = newGame();
    claimRelic(game, "paper_clip");
    const enemyBefore = game.enemy.health;
    game.playCard(handIndex(game, "focus"));
    expect(game.enemy.health).toBe(enemyBefore - 1);
  });

  it("says nothing when the player is already whole", () => {
    const game = newGame();
    game.registerRelic(relicById("mirebloom"));

    game.damageEnemy(999);
    expect(game.message).toBe("The Hollow Knight falls. Claim your rewards before the next foe finds you.");
  });

  it("knits wounds after a victory", () => {
    const game = newGame();
    game.registerRelic(relicById("mirebloom"));

    game.endTurn(); // take 4 damage first, so the charm has wounds to knit
    game.damageEnemy(9999);
    expect(game.health).toBe(60); // 56 + 10, capped at max health
    expect(game.message).toContain("knits your wounds");
  });
});
