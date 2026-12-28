import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Game } from "./Game.js";
import { Game as GameClass } from "./Game.js";

// A 0.999 roll makes every shuffle a no-op, so the reward offers come out in
// catalog order and these tests can rely on exactly which cards and relics
// appear.
beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0.999);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function newGame(): Game {
  return new GameClass();
}

function winFight(game: Game): void {
  game.damageEnemy(9999);
}

/** Kills the current enemy and claims both rewards with the first offers. */
function passReward(game: Game): void {
  winFight(game);
  game.applyRewardCard(0);
  game.applyRewardRelic(0);
}

describe("encounter choice", () => {
  it("offers the next two encounters after a victory", () => {
    const game = newGame();
    passReward(game);

    expect(game.phase).toBe("encounter");
    expect(game.status).toBe("CHOOSE YOUR PATH");
    expect(game.reward).toBeNull();
    expect(game.enemy.health).toBe(0); // the Hollow Knight is still on the stage
    expect(game.encounterOptions.map(enemy => enemy.name)).toEqual([
      "Ash Crawler",
      "Mirebound Brute"
    ]);
  });

  it("keeps the run order when the first option is picked", () => {
    const game = newGame();
    passReward(game);

    expect(game.chooseNextEncounter(0)).toBe(true);

    expect(game.phase).toBe("player");
    expect(game.encounterNumber).toBe(2);
    expect(game.enemy.name).toBe("Ash Crawler");
  });

  it("brings the second option forward when it is picked", () => {
    const game = newGame();
    passReward(game);

    expect(game.chooseNextEncounter(1)).toBe(true);

    expect(game.phase).toBe("player");
    expect(game.enemy.name).toBe("Mirebound Brute");

    // The unchosen encounter fills in later, in order: the Ash Crawler is
    // offered again after the Brute falls.
    passReward(game);
    expect(game.phase).toBe("encounter");
    expect(game.encounterOptions.map(enemy => enemy.name)).toEqual([
      "Ash Crawler",
      "Pale Serpent"
    ]);
  });

  it("lets the player pick the order of the final two fights", () => {
    const game = newGame();
    for (let fought = 0; fought < 4; fought += 1) {
      passReward(game);
      game.chooseNextEncounter(0);
    }
    passReward(game); // the fifth victory leaves the choice open

    expect(game.phase).toBe("encounter");
    expect(game.encounterOptions.map(enemy => enemy.name)).toEqual([
      "Dross Golem",
      "The Inkbound Queen"
    ]);

    expect(game.chooseNextEncounter(1)).toBe(true);
    expect(game.enemy.name).toBe("The Inkbound Queen");
    winFight(game);
    game.applyRewardCard(0);
    game.applyRewardRelic(0);
    expect(game.phase).toBe("player"); // no choice with the Golem left
    expect(game.enemy.name).toBe("Dross Golem");
    winFight(game);
    expect(game.phase).toBe("won");
  });

  it("skips the choice when only one encounter remains", () => {
    const game = newGame();
    for (let fought = 0; fought < 4; fought += 1) {
      passReward(game);
      game.chooseNextEncounter(0);
    }
    passReward(game); // the fifth victory leaves the choice open

    expect(game.chooseNextEncounter(0)).toBe(true); // Dross Golem, in order
    winFight(game);
    game.applyRewardCard(0);
    game.applyRewardRelic(0);

    expect(game.phase).toBe("player"); // straight to the final fight
    expect(game.enemy.name).toBe("The Inkbound Queen");
  });

  it("rejects a choice when no choice is offered", () => {
    const game = newGame();
    expect(game.chooseNextEncounter(0)).toBe(false);
    expect(game.phase).toBe("player");
  });

  it("rejects an out-of-range option and keeps the choice open", () => {
    const game = newGame();
    passReward(game);

    expect(game.chooseNextEncounter(5)).toBe(false);
    expect(game.phase).toBe("encounter");
    expect(game.encounterOptions).toHaveLength(2);
  });

  it("refuses to fight or claim rewards out of turn during the choice", () => {
    const game = newGame();
    passReward(game);

    expect(game.endTurn()).toBe(false);
    expect(game.playCard(0)).toBe(false);
    expect(game.applyRewardCard(0)).toBe(false);
    expect(game.phase).toBe("encounter");
  });
});
