import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRewardPool, type Card } from "../model/Card.js";
import { createRelicPool, type Relic } from "../model/Relic.js";
import type { Game } from "./Game.js";
import { Game as GameClass } from "./Game.js";

// A 0.999 roll makes every shuffle a no-op, so these tests can rely on the
// starter hand and draw pile coming out in catalog order.
beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0.999);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function newGame(): Game {
  return new GameClass();
}

function handIndex(game: Game, cardId: string): number {
  return game.hand.findIndex(card => card.id === cardId);
}

function rewardCard(id: string): Card {
  const card = createRewardPool().find(item => item.id === id);
  if (!card) {
    throw new Error(`Unknown reward card "${id}".`);
  }
  return card;
}

function relicById(id: string): Relic {
  const relic = createRelicPool().find(item => item.id === id);
  if (!relic) {
    throw new Error(`Missing relic "${id}".`);
  }
  return relic;
}

/** Pushes a card onto the top of the draw pile, then draws it into the hand. */
function drawIntoHand(game: Game, card: Card): void {
  (game.drawPile as unknown as Card[]).push(card);
  game.drawCards(1);
}

describe("poison", () => {
  it("seeps for the current stack count, then fades by one", () => {
    const game = newGame();
    game.poisonEnemy(3);

    game.endTurn();
    expect(game.enemy.poison).toBe(2);
    expect(game.enemy.health).toBe(27);

    game.endTurn();
    expect(game.enemy.poison).toBe(1);
    expect(game.enemy.health).toBe(25);

    game.endTurn();
    expect(game.enemy.poison).toBe(0);
    expect(game.enemy.health).toBe(24);

    game.endTurn(); // no stacks left to seep
    expect(game.enemy.health).toBe(24);
  });

  it("seeps through the enemy's block and counts as damage dealt", () => {
    const game = newGame();
    game.endTurn(); // attack 4
    game.endTurn(); // block 4, so the foe is braced at four block
    expect(game.enemy.block).toBe(4);

    game.poisonEnemy(5);
    game.endTurn(); // block resets, attack 5 lands, then the venom seeps
    expect(game.enemy.health).toBe(25);
    expect(game.stats.damageDealt).toBe(5);
  });

  it("can finish the enemy off, opening the reward screen", () => {
    const game = newGame();
    game.poisonEnemy(40);
    game.endTurn();

    expect(game.enemy.health).toBe(0);
    expect(game.phase).toBe("reward");
    expect(game.message).toContain("falls");
  });
});

describe("strength", () => {
  it("boosts every attack and stacks on itself", () => {
    const game = newGame();
    game.gainStrength(2);
    game.gainStrength(3);
    expect(game.playerStrength).toBe(5);
    expect(game.damageEnemy(6)).toBe(11);
  });

  it("persists from one turn to the next", () => {
    const game = newGame();
    game.gainStrength(2);
    game.endTurn();
    expect(game.playerStrength).toBe(2);
    expect(game.damageEnemy(4)).toBe(6);
  });

  it("Harden grants strength the next attack carries", () => {
    const game = newGame();
    drawIntoHand(game, rewardCard("harden"));
    expect(game.playCard(handIndex(game, "harden"))).toBe(true);
    expect(game.playerStrength).toBe(2);
    expect(game.damageEnemy(6)).toBe(8);
  });
});

describe("multi-hit", () => {
  it("Whirling Cuts lands every hit", () => {
    const game = newGame();
    drawIntoHand(game, rewardCard("whirling-cuts"));
    expect(game.playCard(handIndex(game, "whirling-cuts"))).toBe(true);
    expect(game.enemy.health).toBe(20);
    expect(game.stats.damageDealt).toBe(10);
  });

  it("lets strength boost each individual hit", () => {
    const game = newGame();
    game.gainStrength(2);
    drawIntoHand(game, rewardCard("whirling-cuts"));
    expect(game.playCard(handIndex(game, "whirling-cuts"))).toBe(true);
    expect(game.stats.damageDealt).toBe(14);
  });

  it("lets relics adjust each individual hit", () => {
    const game = newGame();
    game.registerRelic(relicById("shard")); // Ember Shard: +2 per hit
    drawIntoHand(game, rewardCard("whirling-cuts"));
    expect(game.playCard(handIndex(game, "whirling-cuts"))).toBe(true);
    expect(game.stats.damageDealt).toBe(14);
  });

  it("stops landing hits once the enemy is down", () => {
    const game = newGame();
    game.damageEnemy(27);
    drawIntoHand(game, rewardCard("whirling-cuts"));
    expect(game.playCard(handIndex(game, "whirling-cuts"))).toBe(true);

    expect(game.phase).toBe("reward");
    expect(game.stats.damageDealt).toBe(32); // 27 + one 5-damage hit, not ten
  });
});

describe("the new cards", () => {
  it("Venom Strike bites and seeps", () => {
    const game = newGame();
    drawIntoHand(game, rewardCard("venom-strike"));
    expect(game.playCard(handIndex(game, "venom-strike"))).toBe(true);
    expect(game.enemy.health).toBe(26);
    expect(game.enemy.poison).toBe(3);
    expect(game.currentEnergy).toBe(2);
  });

  it("Toxic Mist seeps without dealing direct damage", () => {
    const game = newGame();
    drawIntoHand(game, rewardCard("toxic-mist"));
    expect(game.playCard(handIndex(game, "toxic-mist"))).toBe(true);
    expect(game.enemy.health).toBe(30);
    expect(game.enemy.poison).toBe(2);
    expect(game.currentEnergy).toBe(3);
  });

  it("Thorn Guard blocks and seeps", () => {
    const game = newGame();
    drawIntoHand(game, rewardCard("thorn-guard"));
    expect(game.playCard(handIndex(game, "thorn-guard"))).toBe(true);
    expect(game.block).toBe(4);
    expect(game.enemy.poison).toBe(2);
    expect(game.enemy.health).toBe(30);
  });

  it("Deep Focus digs up extra cards", () => {
    const game = newGame();
    drawIntoHand(game, rewardCard("deep-focus"));
    const handSize = game.hand.length;
    expect(game.playCard(handIndex(game, "deep-focus"))).toBe(true);
    expect(game.hand.length).toBe(handSize + 2); // played one, drew three
  });

  it("upgrades deepen the new effects", () => {
    expect(rewardCard("whirling-cuts").upgradedCopy().description).toBe("Deal 7 damage 2 times.");
    expect(rewardCard("venom-strike").upgradedCopy().description).toBe("Deal 6 damage. Apply 4 poison.");
    expect(rewardCard("deep-focus").upgradedCopy().description).toBe("Draw 4 cards.");
    expect(rewardCard("harden").upgradedCopy().description).toBe("Gain 3 strength.");
  });

  it("classifies multi-hits as attacks and the rest as skills", () => {
    expect(rewardCard("whirling-cuts").type).toBe("attack");
    expect(rewardCard("venom-strike").type).toBe("attack");
    expect(rewardCard("harden").type).toBe("skill");
    expect(rewardCard("toxic-mist").type).toBe("skill");
  });
});
