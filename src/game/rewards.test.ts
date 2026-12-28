import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Card } from "../model/Card.js";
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

/** The first card of a pile, or a loud failure if the pile is empty. */
function firstCard(cards: readonly Card[]): Card {
  const card = cards[0];
  if (!card) {
    throw new Error("expected a non-empty card list");
  }
  return card;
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

describe("casting a card away", () => {
  it("burns the chosen card out of the deck", () => {
    const game = newGame();
    winFight(game);
    const deckBefore = game.deckCount;
    const card = firstCard(game.deckCards);
    expect(game.removeCardFromDeck(0)).toBe(true);
    expect(game.deckCount).toBe(deckBefore - 1);
    expect(game.reward?.pickedCard).toBe(true);
    expect(game.deckCards.includes(card)).toBe(false);
    expect(game.removeCardFromDeck(0)).toBe(false);
  });

  it("removes a card from the draw pile", () => {
    const game = newGame();
    winFight(game);
    const card = firstCard(game.drawPile);
    const index = game.deckCards.indexOf(card);
    const drawBefore = game.drawPileCount;
    expect(game.removeCardFromDeck(index)).toBe(true);
    expect(game.drawPileCount).toBe(drawBefore - 1);
    expect(game.deckCards.includes(card)).toBe(false);
  });

  it("removes a card from the hand", () => {
    const game = newGame();
    winFight(game);
    const card = firstCard(game.hand);
    const index = game.deckCards.indexOf(card);
    const handBefore = game.hand.length;
    expect(game.removeCardFromDeck(index)).toBe(true);
    expect(game.hand.length).toBe(handBefore - 1);
    expect(game.hand.includes(card)).toBe(false);
  });

  it("removes a card from the discard pile", () => {
    const game = newGame();
    game.playCard(0); // the played card lands in the discard pile
    winFight(game);
    const card = firstCard(game.discardPile);
    const index = game.deckCards.indexOf(card);
    const discardBefore = game.discardPileCount;
    expect(game.removeCardFromDeck(index)).toBe(true);
    expect(game.discardPileCount).toBe(discardBefore - 1);
    expect(game.discardPile.includes(card)).toBe(false);
  });

  it("rejects an out-of-range index without consuming the card slot", () => {
    const game = newGame();
    winFight(game);
    expect(game.removeCardFromDeck(999)).toBe(false);
    expect(game.reward?.pickedCard).toBe(false);
  });

  it("consumes the card slot without healing or adding a card", () => {
    const game = newGame();
    winFight(game);
    const healthBefore = game.health;
    const deckBefore = game.deckCount;
    expect(game.removeCardFromDeck(0)).toBe(true);
    expect(game.health).toBe(healthBefore);
    expect(game.deckCount).toBe(deckBefore - 1);
    expect(game.applyRewardCard(0)).toBe(false);
  });

  it("advances the run once the relic is also claimed", () => {
    const game = newGame();
    winFight(game);
    expect(game.removeCardFromDeck(0)).toBe(true);
    expect(game.phase).toBe("reward");
    game.applyRewardRelic(0);
    expect(game.phase).toBe("player");
    expect(game.encounterNumber).toBe(2);
  });

  it("records the removal in the run stats", () => {
    const game = newGame();
    winFight(game);
    expect(game.stats.cardsRemoved).toBe(0);
    expect(game.removeCardFromDeck(0)).toBe(true);
    expect(game.stats.cardsRemoved).toBe(1);
  });
});
