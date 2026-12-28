import { Game } from "./game/Game.js";
import { GameView } from "./ui/GameView.js";

const game = new Game();
new GameView(game);
