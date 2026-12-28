import { Game } from "./game/Game.js";
import type { Difficulty } from "./model/Enemy.js";
import { GameView } from "./ui/GameView.js";

function requireElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Required game element not found: ${selector}`);
  }
  return element;
}

function beginRun(difficulty: Difficulty): void {
  const game = new Game(difficulty);
  new GameView(game);
  requireElement<HTMLElement>("#start-screen").hidden = true;
}

requireElement<HTMLButtonElement>("#start-normal").addEventListener("click", () => {
  beginRun("normal");
});
requireElement<HTMLButtonElement>("#start-hard").addEventListener("click", () => {
  beginRun("hard");
});
