import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEncounters } from "../model/Enemy.js";
import { Game as GameClass } from "./Game.js";

beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0.999);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("difficulty selection", () => {
  it("defaults to normal and keeps enemies exactly as written", () => {
    const game = new GameClass();
    expect(game.difficulty).toBe("normal");
    expect(game.enemy.name).toBe("The Hollow Knight");
    expect(game.enemy.maxHealth).toBe(30);
    expect(game.enemy.moves.map(move => move.amount)).toEqual([4, 4, 5]);
  });

  it("scales health and attack damage up 20% on hard, leaving other moves alone", () => {
    const game = new GameClass("hard");
    expect(game.difficulty).toBe("hard");
    expect(game.enemy.maxHealth).toBe(36);
    expect(game.enemy.health).toBe(36);
    expect(game.enemy.moves.map(move => move.amount)).toEqual([5, 4, 6]);
  });

  it("scales every encounter on hard, not just the first", () => {
    const encounters = createEncounters("hard");
    const brute = encounters[2];
    expect(brute?.name).toBe("Mirebound Brute");
    expect(brute?.maxHealth).toBe(58);
    expect(brute?.moves.map(move => move.amount)).toEqual([8, 5, 11]);
  });

  it("offers one fewer reward card on hard", () => {
    const game = new GameClass("hard");
    game.damageEnemy(999);
    expect(game.reward?.cards).toHaveLength(2);
    expect(game.reward?.relics).toHaveLength(3);
  });

  it("still offers three reward cards on normal", () => {
    const game = new GameClass();
    game.damageEnemy(999);
    expect(game.reward?.cards).toHaveLength(3);
    expect(game.reward?.relics).toHaveLength(3);
  });

  it("keeps the chosen difficulty across restarts", () => {
    const game = new GameClass("hard");
    game.startNewRun();
    expect(game.difficulty).toBe("hard");
    expect(game.enemy.maxHealth).toBe(36);
  });
});
