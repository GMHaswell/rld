import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Game } from "./Game.js";
import { Game as GameClass } from "./Game.js";

// A 0.999 roll makes every shuffle a no-op (the swap index always equals the
// current index), so decks and reward offers come out in catalog order and
// these tests can rely on exactly which cards and relics appear.
beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0.999);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function handIndex(game: Game, cardId: string): number {
  return game.hand.findIndex(card => card.id === cardId);
}

function newGame(): Game {
  return new GameClass();
}

describe("a fresh run", () => {
  it("starts the player whole, with a full hand of five", () => {
    const game = newGame();
    expect(game.health).toBe(60);
    expect(game.maxHealth).toBe(60);
    expect(game.block).toBe(0);
    expect(game.playerWeak).toBe(0);
    expect(game.currentEnergy).toBe(3);
    expect(game.energyLimit).toBe(3);
    expect(game.turn).toBe(1);
    expect(game.encounterNumber).toBe(1);
    expect(game.encounterCount).toBe(7);
    expect(game.phase).toBe("player");
    expect(game.hand).toHaveLength(5);
    expect(game.drawPileCount).toBe(6);
    expect(game.discardPileCount).toBe(0);
    expect(game.deckCount).toBe(11);
    expect(game.relics).toHaveLength(0);
    expect(game.reward).toBeNull();
    expect(game.stats).toEqual({ damageDealt: 0, damageTaken: 0, cardsPlayed: 0, cardsRemoved: 0, cardsUpgraded: 0 });
  });
});

describe("playing cards", () => {
  it("spends energy, discards the card, and lands the hit", () => {
    const game = newGame();
    const heavyIndex = handIndex(game, "heavy");
    expect(game.playCard(heavyIndex)).toBe(true);
    expect(game.currentEnergy).toBe(1);
    expect(game.hand).toHaveLength(4);
    expect(game.discardPileCount).toBe(1);
    expect(game.stats.cardsPlayed).toBe(1);
    expect(game.enemy.health).toBe(16);
    expect(game.stats.damageDealt).toBe(14);
  });

  it("gains block from a skill card", () => {
    const game = newGame();
    const defendIndex = handIndex(game, "defend");
    expect(game.playCard(defendIndex)).toBe(true);
    expect(game.block).toBe(5);
    expect(game.currentEnergy).toBe(2);
  });

  it("draws a replacement card from Gather", () => {
    const game = newGame();
    const focusIndex = handIndex(game, "focus");
    expect(game.playCard(focusIndex)).toBe(true);
    expect(game.currentEnergy).toBe(3);
    expect(game.hand).toHaveLength(5); // played one, drew one
  });

  it("refuses a card when the player runs out of energy", () => {
    const game = newGame();
    expect(game.playCard(handIndex(game, "focus"))).toBe(true); // costs nothing
    expect(game.playCard(handIndex(game, "heavy"))).toBe(true); // leaves 1
    expect(game.playCard(handIndex(game, "defend"))).toBe(true); // spends it
    expect(game.currentEnergy).toBe(0);

    const enemyHealth = game.enemy.health;
    const playedBefore = game.stats.cardsPlayed;
    const handSize = game.hand.length;
    expect(game.playCard(handIndex(game, "defend"))).toBe(false);
    expect(game.currentEnergy).toBe(0);
    expect(game.enemy.health).toBe(enemyHealth);
    expect(game.stats.cardsPlayed).toBe(playedBefore);
    expect(game.hand).toHaveLength(handSize);
  });

  it("refuses to play or end the turn once the fight is over", () => {
    const game = newGame();
    game.damageEnemy(999);
    expect(game.phase).toBe("reward");
    const handSize = game.hand.length;
    expect(game.playCard(0)).toBe(false);
    expect(game.hand).toHaveLength(handSize);
    expect(game.endTurn()).toBe(false);
  });

  it("refuses an index outside the hand", () => {
    const game = newGame();
    expect(game.playCard(50)).toBe(false);
    expect(game.playCard(-1)).toBe(false);
    expect(game.stats.cardsPlayed).toBe(0);
  });
});

describe("damage", () => {
  it("penalizes outgoing damage by two per player weak stack", () => {
    const game = newGame();
    game.applyWeakToPlayer(1);
    expect(game.damageEnemy(6)).toBe(4);
    expect(game.enemy.health).toBe(26);
    expect(game.stats.damageDealt).toBe(4);
  });

  it("never deals negative damage", () => {
    const game = newGame();
    game.applyWeakToPlayer(3);
    expect(game.damageEnemy(6)).toBe(0);
    expect(game.enemy.health).toBe(30);
  });

  it("caps player weak at three stacks and lets it fade", () => {
    const game = newGame();
    game.applyWeakToPlayer(5);
    expect(game.playerWeak).toBe(3);
    game.reducePlayerWeak();
    expect(game.playerWeak).toBe(2);
    game.reducePlayerWeak();
    game.reducePlayerWeak();
    expect(game.playerWeak).toBe(0);
  });

  it("ends the fight when the enemy runs out of health", () => {
    const game = newGame();
    expect(game.damageEnemy(16)).toBe(16);
    expect(game.enemy.health).toBe(14);
    expect(game.phase).toBe("player");
    expect(game.damageEnemy(20)).toBe(20); // the stat keeps the whole amount, overkill included
    expect(game.enemy.health).toBe(0);
    expect(game.phase).toBe("reward");
  });
});

describe("healing and energy", () => {
  it("heals up to max health and reports what was restored", () => {
    const game = newGame();
    expect(game.healPlayer(12)).toBe(0); // already whole
    game.endTurn(); // the Hollow Knight opens with a 4-damage attack
    expect(game.health).toBe(56);
    expect(game.healPlayer(5)).toBe(4); // capped at max health
    expect(game.health).toBe(60);
    expect(game.healPlayer(12)).toBe(0); // capped at max
  });

  it("raises max health and current health together", () => {
    const game = newGame();
    game.increaseMaxHealth(10);
    expect(game.maxHealth).toBe(70);
    expect(game.health).toBe(70);
  });

  it("grants extra energy beyond the limit for this turn", () => {
    const game = newGame();
    game.gainEnergy(1);
    expect(game.currentEnergy).toBe(4);
    expect(game.energyLimit).toBe(3);
  });
});

describe("ending the turn", () => {
  it("lets the enemy make its next move, then resets the player turn", () => {
    const game = newGame();
    game.endTurn();
    expect(game.turn).toBe(2);
    expect(game.phase).toBe("player");
    expect(game.currentEnergy).toBe(3);
    expect(game.hand).toHaveLength(5);
    expect(game.block).toBe(0);
    expect(game.health).toBe(56);
    expect(game.stats.damageTaken).toBe(4);
  });

  it("lets block absorb the enemy's attack", () => {
    const game = newGame();
    game.gainBlock(10);
    game.endTurn();
    expect(game.health).toBe(60);
    expect(game.stats.damageTaken).toBe(0);
    expect(game.message).toContain("absorbs");
  });

  it("passes through whatever the block does not cover", () => {
    const game = newGame();
    game.gainBlock(2);
    game.endTurn();
    expect(game.health).toBe(58);
    expect(game.block).toBe(0);
    expect(game.stats.damageTaken).toBe(2);
  });

  it("keeps the enemy's cycle going, including its block", () => {
    const game = newGame();
    game.endTurn(); // attack 4
    expect(game.enemy.block).toBe(0);
    game.endTurn(); // block 4
    expect(game.enemy.block).toBe(4);
    expect(game.health).toBe(56);
    game.endTurn(); // its block resets, then attack 5
    expect(game.enemy.block).toBe(0);
    expect(game.health).toBe(51);
    game.endTurn(); // the cycle wraps around: attack 4 again
    expect(game.health).toBe(47);
  });

  it("weakened enemies deal less, and the weak fades after their move", () => {
    const game = newGame();
    game.weakenEnemy(1);
    game.endTurn(); // attack 4 minus 2
    expect(game.health).toBe(58);
    expect(game.enemy.weakLevels).toBe(0);
    game.weakenEnemy(5);
    expect(game.enemy.weakLevels).toBe(3); // capped at three stacks
  });

  it("ends the run when the player falls", () => {
    const game = newGame();
    let turns = 0;
    while (game.phase === "player") {
      game.endTurn();
      turns += 1;
    }
    expect(game.phase).toBe("lost");
    expect(game.health).toBe(0);
    expect(game.status).toBe("JOURNEY ENDED");
    expect(game.stats.damageTaken).toBe(63); // includes 3 overkill on the killing blow
    expect(turns).toBeGreaterThan(10);
  });
});

describe("card piles", () => {
  it("reshuffles the discard pile when the draw pile runs out", () => {
    const game = newGame();
    game.drawCards(game.drawPileCount);
    expect(game.hand).toHaveLength(11);
    expect(game.drawPileCount).toBe(0);

    game.playCard(handIndex(game, "focus")); // free
    game.playCard(handIndex(game, "heavy")); // costs 2
    expect(game.discardPileCount).toBe(2);

    game.drawCards(9); // both discard cards come back, then the deck is exhausted
    expect(game.hand).toHaveLength(11);
    expect(game.discardPileCount).toBe(0);
    expect(game.drawPileCount).toBe(0);
    expect(game.hand.map(card => card.id).sort()).toEqual(
      ["defend", "defend", "defend", "defend", "focus", "heavy", "rend", "strike", "strike", "strike", "strike"]
    );
  });

  it("discards the hand before drawing the next one", () => {
    const game = newGame();
    game.endTurn();
    expect(game.discardPileCount).toBe(5);
    expect(game.hand).toHaveLength(5);
  });
});
