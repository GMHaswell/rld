import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Game } from "./Game.js";
import { Game as GameClass } from "./Game.js";

// A 0.999 roll makes every shuffle a no-op, so both the starter deck and the
// reward offers come out in catalog order and these tests can rely on exactly
// which cards and relics appear.
beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0.999);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function newGame(): Game {
  return new GameClass();
}

/** Kills the current enemy so the reward appears. */
function winFight(game: Game): void {
  game.damageEnemy(9999);
}

describe("the reward after a victory", () => {
  it("offers three cards and three relics", () => {
    const game = newGame();
    winFight(game);
    expect(game.phase).toBe("reward");
    expect(game.status).toBe("CLAIM YOUR REWARDS");
    expect(game.reward?.cards.map(card => card.id)).toEqual(["jab", "shield-bash", "vampiric-bolt"]);
    expect(game.reward?.relics.map(relic => relic.id)).toEqual(["chalice", "mirebloom", "pendant"]);
    expect(game.reward?.pickedCard).toBe(false);
    expect(game.reward?.pickedRelic).toBe(false);
  });

  it("adds the chosen card to the deck once", () => {
    const game = newGame();
    winFight(game);
    const deckBefore = game.deckCount;
    expect(game.applyRewardCard(0)).toBe(true);
    expect(game.deckCount).toBe(deckBefore + 1);
    expect(game.reward?.pickedCard).toBe(true);
    expect(game.applyRewardCard(1)).toBe(false);
  });

  it("rests at the fight to recover health", () => {
    const game = newGame();
    winFight(game);
    expect(game.restAtFight()).toBe(true);
    expect(game.health).toBe(60); // the fight started whole, so nothing is restored
    expect(game.reward?.pickedCard).toBe(true);
    expect(game.restAtFight()).toBe(false);
  });

  it("lets the rest heal up to max health", () => {
    const game = newGame();
    game.endTurn(); // the first fight opens with a 4-damage attack
    winFight(game);
    expect(game.health).toBe(56);
    expect(game.restAtFight()).toBe(true);
    expect(game.health).toBe(60);
  });

  it("installs the chosen relic", () => {
    const game = newGame();
    winFight(game);
    expect(game.applyRewardRelic(2)).toBe(true);
    expect(game.hasRelic("pendant")).toBe(true);
    expect(game.reward?.pickedRelic).toBe(true);
    expect(game.applyRewardRelic(0)).toBe(false);
  });

  it("only advances once both rewards are claimed", () => {
    const game = newGame();
    winFight(game);
    expect(game.encounterNumber).toBe(1);
    expect(game.turn).toBe(1);

    game.applyRewardCard(0);
    expect(game.phase).toBe("reward"); // the relic is still out there

    game.applyRewardRelic(0);
    expect(game.phase).toBe("player");
    expect(game.encounterNumber).toBe(2);
    expect(game.enemy.health).toBe(36); // the Ash Crawler steps up
    expect(game.reward).toBeNull();
  });
});

describe("the turn reset", () => {
  it("starts the next encounter with a fresh hand and full energy", () => {
    const game = newGame();
    winFight(game);
    game.applyRewardCard(0);
    game.applyRewardRelic(0);

    expect(game.phase).toBe("player");
    expect(game.turn).toBe(2);
    expect(game.currentEnergy).toBe(4); // the chalice's onAcquire raised the limit
    expect(game.energyLimit).toBe(4);
    expect(game.hand).toHaveLength(5);
    expect(game.block).toBe(0);
  });

  it("wins the run on the last fight", () => {
    const game = newGame();
    for (let encounter = 1; encounter <= game.encounterCount; encounter += 1) {
      winFight(game);
      if (encounter === game.encounterCount) {
        break; // the final victory has no reward to claim
      }
      game.applyRewardCard(0);
      game.applyRewardRelic(0);
    }
    expect(game.phase).toBe("won");
    expect(game.status).toBe("JOURNEY COMPLETE");
    expect(game.reward).toBeNull();
    expect(game.enemy.health).toBe(0);
  });
});
