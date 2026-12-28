import type { Game } from "../game/Game.js";
import type { Card } from "../model/Card.js";
import type { Enemy } from "../model/Enemy.js";

interface GameElements {
  encounterCount: HTMLSpanElement;
  enemyStage: HTMLDivElement;
  enemyName: HTMLHeadingElement;
  enemyFigure: HTMLDivElement;
  enemyIntent: HTMLDivElement;
  enemyBlock: HTMLSpanElement;
  enemyStrength: HTMLSpanElement;
  enemyWeak: HTMLSpanElement;
  enemyPoison: HTMLSpanElement;
  enemyHealthText: HTMLSpanElement;
  enemyHealthFill: HTMLDivElement;
  turnCount: HTMLSpanElement;
  combatMessage: HTMLParagraphElement;
  runSummary: HTMLElement;
  playerPanel: HTMLElement;
  playerHealthText: HTMLElement;
  playerHealthFill: HTMLDivElement;
  playerBlock: HTMLElement;
  playerWeak: HTMLElement;
  playerWeakText: HTMLElement;
  playerStrength: HTMLElement;
  playerStrengthText: HTMLElement;
  energyOrbs: HTMLDivElement;
  relicRow: HTMLDivElement;
  drawPileButton: HTMLButtonElement;
  drawCount: HTMLElement;
  discardPileButton: HTMLButtonElement;
  discardCount: HTMLElement;
  pilePanel: HTMLDivElement;
  handHint: HTMLParagraphElement;
  hand: HTMLDivElement;
  endTurnButton: HTMLButtonElement;
  restartButton: HTMLButtonElement;
  runStatus: HTMLElement;
  difficultyTag: HTMLElement;
}

type PileName = "draw" | "discard";

function requireElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Required game element not found: ${selector}`);
  }
  return element;
}

export class GameView {
  private readonly elements: GameElements = {
    encounterCount: requireElement<HTMLSpanElement>("#encounter-count"),
    enemyStage: requireElement<HTMLDivElement>("#enemy-stage"),
    enemyName: requireElement<HTMLHeadingElement>("#enemy-name"),
    enemyFigure: requireElement<HTMLDivElement>("#enemy-figure"),
    enemyIntent: requireElement<HTMLDivElement>("#enemy-intent"),
    enemyBlock: requireElement<HTMLSpanElement>("#enemy-block"),
    enemyStrength: requireElement<HTMLSpanElement>("#enemy-strength"),
    enemyWeak: requireElement<HTMLSpanElement>("#enemy-weak"),
    enemyPoison: requireElement<HTMLSpanElement>("#enemy-poison"),
    enemyHealthText: requireElement<HTMLSpanElement>("#enemy-health-text"),
    enemyHealthFill: requireElement<HTMLDivElement>("#enemy-health-fill"),
    turnCount: requireElement<HTMLSpanElement>("#turn-count"),
    combatMessage: requireElement<HTMLParagraphElement>("#combat-message"),
    runSummary: requireElement<HTMLElement>("#run-summary"),
    playerPanel: requireElement<HTMLElement>("#player-panel"),
    playerHealthText: requireElement<HTMLElement>("#player-health-text"),
    playerHealthFill: requireElement<HTMLDivElement>("#player-health-fill"),
    playerBlock: requireElement<HTMLElement>("#player-block"),
    playerWeak: requireElement<HTMLElement>("#player-weak"),
    playerWeakText: requireElement<HTMLElement>("#player-weak-text"),
    playerStrength: requireElement<HTMLElement>("#player-strength"),
    playerStrengthText: requireElement<HTMLElement>("#player-strength-text"),
    energyOrbs: requireElement<HTMLDivElement>("#energy-orbs"),
    relicRow: requireElement<HTMLDivElement>("#relic-row"),
    drawPileButton: requireElement<HTMLButtonElement>("#draw-pile-button"),
    drawCount: requireElement<HTMLElement>("#draw-count"),
    discardPileButton: requireElement<HTMLButtonElement>("#discard-pile-button"),
    discardCount: requireElement<HTMLElement>("#discard-count"),
    pilePanel: requireElement<HTMLDivElement>("#pile-panel"),
    handHint: requireElement<HTMLParagraphElement>("#hand-hint"),
    hand: requireElement<HTMLDivElement>("#hand"),
    endTurnButton: requireElement<HTMLButtonElement>("#end-turn-button"),
    restartButton: requireElement<HTMLButtonElement>("#restart-button"),
    runStatus: requireElement<HTMLElement>("#run-status"),
    difficultyTag: requireElement<HTMLElement>("#difficulty-tag")
  };

  private openPile: PileName | null = null;
  private removingCard = false;
  private upgradingCard = false;
  private drawnCards = new Set<Card>();

  public constructor(private readonly game: Game) {
    this.elements.endTurnButton.addEventListener("click", () => {
      const handBefore = [...this.game.hand];
      const healthBefore = this.game.health;
      const enemyMove = this.game.enemy.nextMove.kind;
      if (this.game.endTurn()) {
        this.markDrawnCards(handBefore);
        this.playEnemyMoveFeedback(enemyMove);
        this.playHitFeedback(0, this.game.health - healthBefore);
        this.render();
      }
    });
    this.elements.restartButton.addEventListener("click", () => {
      this.openPile = null;
      this.removingCard = false;
      this.upgradingCard = false;
      this.game.startNewRun();
      this.drawnCards = new Set(this.game.hand);
      this.render();
    });
    this.elements.drawPileButton.addEventListener("click", () => {
      this.openPile = this.openPile === "draw" ? null : "draw";
      this.renderPile();
    });
    this.elements.discardPileButton.addEventListener("click", () => {
      this.openPile = this.openPile === "discard" ? null : "discard";
      this.renderPile();
    });
    this.drawnCards = new Set(this.game.hand);
    this.render();
  }

  private render(): void {
    if (this.game.phase !== "reward") {
      this.removingCard = false;
      this.upgradingCard = false;
    }
    const enemy = this.game.enemy;
    const gameOver = this.game.phase === "won" || this.game.phase === "lost";
    this.elements.encounterCount.textContent = String(this.game.encounterNumber).padStart(2, "0");
    this.elements.enemyName.textContent = enemy.name;
    this.elements.enemyFigure.textContent = enemy.icon;
    this.elements.enemyFigure.classList.toggle("enemy-defeated", enemy.isDefeated);
    this.elements.enemyHealthText.textContent = `${enemy.health} / ${enemy.maxHealth}`;
    this.elements.enemyHealthFill.style.width = `${(enemy.health / enemy.maxHealth) * 100}%`;
    const move = enemy.nextMove;
    this.elements.enemyIntent.replaceChildren();
    let intentIcon: string;
    let intentDetail: string;
    if (move.kind === "attack") {
      intentIcon = "⚔";
      intentDetail = move.weak > 0
        ? `${enemy.damageForMove(move)} damage, ${move.weak} Weak`
        : `${enemy.damageForMove(move)} damage`;
    } else if (move.kind === "block") {
      intentIcon = "⬟";
      intentDetail = `gains ${move.amount} block`;
    } else {
      intentIcon = "▲";
      intentDetail = `gains ${move.amount} strength`;
    }
    this.elements.enemyIntent.append(document.createTextNode(`${intentIcon}  INTENDS`));
    const intentStrong = document.createElement("strong");
    intentStrong.textContent = intentDetail;
    this.elements.enemyIntent.append(intentStrong);
    this.elements.enemyIntent.hidden = gameOver;
    this.elements.enemyBlock.hidden = enemy.block === 0 || gameOver;
    this.elements.enemyBlock.textContent = `⬟ ${enemy.block} BLOCK`;
    this.elements.enemyStrength.hidden = enemy.strength === 0 || gameOver;
    this.elements.enemyStrength.textContent = `▲ ${enemy.strength} STR`;
    this.elements.enemyWeak.hidden = enemy.weakLevels === 0 || gameOver;
    this.elements.enemyWeak.textContent = `WEAK −${enemy.weakLevels * 2} DMG`;
    this.elements.enemyPoison.hidden = enemy.poison === 0 || gameOver;
    this.elements.enemyPoison.textContent = `☣ ${enemy.poison} POISON`;
    this.elements.turnCount.textContent = String(this.game.turn);
    this.elements.combatMessage.textContent = this.game.message;
    this.renderSummary();
    this.elements.playerHealthText.textContent = `${this.game.health} / ${this.game.maxHealth}`;
    this.elements.playerHealthFill.style.width = `${(this.game.health / this.game.maxHealth) * 100}%`;
    this.elements.playerBlock.textContent = String(this.game.block);
    const playerWeak = this.game.playerWeak;
    this.elements.playerWeak.hidden = playerWeak === 0;
    this.elements.playerWeakText.textContent = `×${playerWeak} (−${playerWeak * 2} dmg)`;
    const playerStrength = this.game.playerStrength;
    this.elements.playerStrength.hidden = playerStrength === 0;
    this.elements.playerStrengthText.textContent = `+${playerStrength} dmg`;
    this.renderEnergy();
    this.renderRelics();
    this.renderPile();
    this.elements.handHint.textContent = this.game.phase === "player"
      ? "Choose a card to play"
      : this.game.phase === "reward"
        ? "Take a card, rest, upgrade, or cast one away — then claim a relic"
        : this.game.phase === "encounter"
          ? "Choose your next encounter"
          : "Combat is over";
    this.elements.endTurnButton.disabled = this.game.phase !== "player";
    if (gameOver) {
      this.elements.endTurnButton.textContent = "Run over";
    } else {
      const arrow = document.createElement("span");
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "→";
      this.elements.endTurnButton.replaceChildren(document.createTextNode("End turn "), arrow);
    }
    this.elements.runStatus.textContent = this.game.status;
    const isHard = this.game.difficulty === "hard";
    this.elements.difficultyTag.hidden = !isHard;
    this.elements.difficultyTag.textContent = isHard ? "HARD" : "";
    this.renderHand();
  }

  private renderEnergy(): void {
    this.elements.energyOrbs.replaceChildren();
    for (let index = 0; index < this.game.energyLimit; index += 1) {
      const orb = document.createElement("span");
      orb.className = `energy-orb${index >= this.game.currentEnergy ? " spent" : ""}`;
      orb.setAttribute("aria-hidden", "true");
      this.elements.energyOrbs.append(orb);
    }
    this.elements.energyOrbs.setAttribute(
      "aria-label",
      `${this.game.currentEnergy} of ${this.game.energyLimit} energy`
    );
  }

  private renderRelics(): void {
    const row = this.elements.relicRow;
    row.replaceChildren();
    for (const relic of this.game.relics) {
      const chip = document.createElement("span");
      chip.className = "relic-chip";
      chip.title = relic.description;
      chip.setAttribute("aria-label", `${relic.name}. ${relic.description}`);
      const icon = document.createElement("span");
      icon.className = "relic-chip-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = relic.icon;
      chip.append(icon, document.createTextNode(relic.name));
      row.append(chip);
    }
    row.hidden = this.game.relics.length === 0;
  }

  private renderPile(): void {
    const { drawPileButton, discardPileButton, drawCount, discardCount, pilePanel } = this.elements;
    drawCount.textContent = String(this.game.drawPileCount);
    discardCount.textContent = String(this.game.discardPileCount);
    drawPileButton.setAttribute("aria-expanded", String(this.openPile === "draw"));
    discardPileButton.setAttribute("aria-expanded", String(this.openPile === "discard"));

    pilePanel.replaceChildren();
    if (this.openPile === null) {
      pilePanel.hidden = true;
      return;
    }

    const pile = this.openPile === "draw" ? this.game.drawPile : this.game.discardPile;
    pilePanel.hidden = false;
    const title = document.createElement("p");
    title.className = "pile-title";
    title.textContent = `YOUR DECK — ${this.game.deckCount} CARDS, ${pile.length} IN THE ${this.openPile.toUpperCase()} PILE`;
    pilePanel.append(title);

    const list = document.createElement("div");
    list.className = "pile-list";
    for (const card of pile) {
      const chip = document.createElement("span");
      chip.className = `pile-chip ${card.type}`;
      chip.title = card.description;
      const icon = document.createElement("span");
      icon.className = "pile-chip-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = card.icon;
      chip.append(icon, document.createTextNode(card.upgraded ? `${card.name} +` : card.name));
      list.append(chip);
    }
    if (pile.length === 0) {
      const empty = document.createElement("span");
      empty.className = "pile-empty";
      empty.textContent = "This pile is empty.";
      list.append(empty);
    }
    pilePanel.append(list);
  }

  private renderSummary(): void {
    const summary = this.elements.runSummary;
    const gameOver = this.game.phase === "won" || this.game.phase === "lost";
    if (!gameOver) {
      summary.hidden = true;
      summary.replaceChildren();
      return;
    }

    summary.hidden = false;
    summary.replaceChildren();
    const title = document.createElement("p");
    title.className = "summary-title";
    title.textContent = this.game.status;
    summary.append(title);

    this.appendSummaryRow(summary, "TURN", String(this.game.turn));
    this.appendSummaryRow(summary, "ENCOUNTER", `${this.game.encounterNumber} OF ${this.game.encounterCount}`);
    this.appendSummaryRow(summary, "DAMAGE DEALT", String(this.game.stats.damageDealt));
    this.appendSummaryRow(summary, "DAMAGE TAKEN", String(this.game.stats.damageTaken));
    this.appendSummaryRow(summary, "CARDS PLAYED", String(this.game.stats.cardsPlayed));
    this.appendSummaryRow(summary, "CARDS REMOVED", String(this.game.stats.cardsRemoved));
    this.appendSummaryRow(summary, "CARDS UPGRADED", String(this.game.stats.cardsUpgraded));
    const relicNames = this.game.relics.length > 0
      ? this.game.relics.map(relic => relic.name).join(" · ")
      : "—";
    this.appendSummaryRow(summary, "RELICS", relicNames);
  }

  private appendSummaryRow(summary: HTMLElement, key: string, value: string): void {
    const row = document.createElement("div");
    row.className = "summary-row";
    const keySpan = document.createElement("span");
    keySpan.className = "summary-key";
    keySpan.textContent = key;
    const valueSpan = document.createElement("span");
    valueSpan.className = "summary-value";
    valueSpan.textContent = value;
    row.append(keySpan, valueSpan);
    summary.append(row);
  }

  private renderHand(): void {
    this.elements.hand.replaceChildren();
    if (this.game.phase === "encounter") {
      this.renderEncounterChoice();
      return;
    }
    if (this.game.phase === "reward") {
      this.drawnCards.clear();
      if (this.removingCard) {
        this.renderRemovePicker();
      } else if (this.upgradingCard) {
        this.renderUpgradePicker();
      } else {
        this.renderReward();
      }
      return;
    }

    this.game.hand.forEach((card, index) => {
      const button = this.buildCardButton(card, this.game.currentEnergy < card.cost);
      if (this.drawnCards.has(card)) {
        button.classList.add("card-draw");
        button.style.setProperty("--deal-index", String(index));
      }
      button.addEventListener("click", () => {
        const handBefore = [...this.game.hand];
        const enemyHealthBefore = this.game.enemy.health;
        const playerHealthBefore = this.game.health;
        if (this.game.playCard(index)) {
          this.markDrawnCards(handBefore);
          this.playCardFlight(button);
          this.playHitFeedback(
            enemyHealthBefore - this.game.enemy.health,
            this.game.health - playerHealthBefore
          );
          this.render();
        }
      });
      this.elements.hand.append(button);
    });
    this.drawnCards.clear();

    if (this.game.hand.length === 0) {
      const emptyHand = document.createElement("p");
      emptyHand.className = "empty-hand";
      emptyHand.textContent = this.game.phase === "player"
        ? "Your hand is empty. End your turn to draw."
        : "The turn is over.";
      this.elements.hand.append(emptyHand);
    }
  }

  private renderReward(): void {
    const reward = this.game.reward;
    if (!reward) {
      const empty = document.createElement("p");
      empty.className = "empty-hand";
      empty.textContent = "The spoils are spent.";
      this.elements.hand.append(empty);
      return;
    }

    const column = document.createElement("div");
    column.className = "reward-column";

    const cardRow = document.createElement("div");
    cardRow.className = "reward-row";
    cardRow.append(this.buildRewardTitle("THE FOE IS BROKEN — TAKE A CARD, OR REST"));
    reward.cards.forEach((card, index) => {
      const button = this.buildCardButton(card, reward.pickedCard);
      button.addEventListener("click", () => {
        if (this.game.applyRewardCard(index)) {
          this.render();
        }
      });
      cardRow.append(button);
    });

    const restButton = document.createElement("button");
    restButton.type = "button";
    restButton.className = "rest-option";
    restButton.disabled = reward.pickedCard || this.game.health >= this.game.maxHealth;
    restButton.setAttribute("aria-label", "Rest at the fight: recover 12 HP instead of taking a card.");
    const restIcon = document.createElement("span");
    restIcon.className = "rest-icon";
    restIcon.setAttribute("aria-hidden", "true");
    restIcon.textContent = "♨";
    const restName = document.createElement("span");
    restName.className = "rest-name";
    restName.textContent = "Rest at the fight";
    const restDesc = document.createElement("span");
    restDesc.className = "rest-desc";
    const restHeal = document.createElement("strong");
    restHeal.textContent = "12 HP";
    restDesc.append(document.createTextNode("Recover "), restHeal, document.createTextNode(" instead of taking a card."));
    restButton.append(restIcon, restName, restDesc);
    restButton.addEventListener("click", () => {
      const healthBefore = this.game.health;
      if (this.game.restAtFight()) {
        this.playHitFeedback(0, this.game.health - healthBefore);
        this.render();
      }
    });
    cardRow.append(restButton);

    const upgradeButton = document.createElement("button");
    upgradeButton.type = "button";
    upgradeButton.className = "upgrade-option";
    upgradeButton.disabled = reward.pickedCard || this.game.deckCards.every(card => card.upgraded);
    upgradeButton.setAttribute("aria-label", "Upgrade a card: pick a card from your deck to forge anew with boosted effects.");
    const upgradeIcon = document.createElement("span");
    upgradeIcon.className = "upgrade-icon";
    upgradeIcon.setAttribute("aria-hidden", "true");
    upgradeIcon.textContent = "⬆";
    const upgradeName = document.createElement("span");
    upgradeName.className = "upgrade-name";
    upgradeName.textContent = "Upgrade a card";
    const upgradeDesc = document.createElement("span");
    upgradeDesc.className = "upgrade-desc";
    upgradeDesc.textContent = "Forge a card anew with boosted effects.";
    upgradeButton.append(upgradeIcon, upgradeName, upgradeDesc);
    upgradeButton.addEventListener("click", () => {
      this.upgradingCard = true;
      this.render();
    });
    cardRow.append(upgradeButton);

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-option";
    removeButton.disabled = reward.pickedCard || this.game.deckCount === 0;
    removeButton.setAttribute("aria-label", "Cast away a card: pick a card from your deck to remove for the rest of the run.");
    const removeIcon = document.createElement("span");
    removeIcon.className = "remove-icon";
    removeIcon.setAttribute("aria-hidden", "true");
    removeIcon.textContent = "✕";
    const removeName = document.createElement("span");
    removeName.className = "remove-name";
    removeName.textContent = "Cast away a card";
    const removeDesc = document.createElement("span");
    removeDesc.className = "remove-desc";
    removeDesc.textContent = "Permanently remove a card from your deck.";
    removeButton.append(removeIcon, removeName, removeDesc);
    removeButton.addEventListener("click", () => {
      this.removingCard = true;
      this.render();
    });
    cardRow.append(removeButton);

    const relicRow = document.createElement("div");
    relicRow.className = "reward-row";
    relicRow.append(this.buildRewardTitle("THE ARCHIVE OFFERS — TAKE A RELIC"));
    reward.relics.forEach((relic, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "relic-offer";
      button.disabled = reward.pickedRelic;
      button.setAttribute("aria-label", `${relic.name}. ${relic.description}`);
      const iconSpan = document.createElement("span");
      iconSpan.className = "relic-offer-icon";
      iconSpan.setAttribute("aria-hidden", "true");
      iconSpan.textContent = relic.icon;
      const nameSpan = document.createElement("span");
      nameSpan.className = "relic-offer-name";
      nameSpan.textContent = relic.name;
      const descSpan = document.createElement("span");
      descSpan.className = "relic-offer-desc";
      descSpan.textContent = relic.description;
      button.append(iconSpan, nameSpan, descSpan);
      button.addEventListener("click", () => {
        if (this.game.applyRewardRelic(index)) {
          this.render();
        }
      });
      relicRow.append(button);
    });

    column.append(cardRow, relicRow);
    this.elements.hand.append(column);
  }

  private renderEncounterChoice(): void {
    const column = document.createElement("div");
    column.className = "reward-column";

    const row = document.createElement("div");
    row.className = "reward-row";
    row.append(this.buildRewardTitle("THE ARCHIVE SHIFTS — CHOOSE YOUR NEXT ENCOUNTER"));

    this.game.encounterOptions.forEach((enemy, index) => {
      const firstMove = this.describeFirstMove(enemy);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "encounter-choice";
      button.setAttribute(
        "aria-label",
        `Fight ${enemy.name} next. ${enemy.maxHealth} HP. ${firstMove}.`
      );
      const icon = document.createElement("span");
      icon.className = "encounter-choice-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = enemy.icon;
      const name = document.createElement("span");
      name.className = "encounter-choice-name";
      name.textContent = enemy.name;
      const desc = document.createElement("span");
      desc.className = "encounter-choice-desc";
      desc.textContent = `${enemy.maxHealth} HP — ${firstMove}`;
      button.append(icon, name, desc);
      button.addEventListener("click", () => {
        if (this.game.chooseNextEncounter(index)) {
          this.render();
        }
      });
      row.append(button);
    });

    column.append(row);
    this.elements.hand.append(column);
  }

  private describeFirstMove(enemy: Enemy): string {
    const move = enemy.moves[0];
    if (!move) {
      return "an unknown first move";
    }
    if (move.kind === "attack") {
      return move.weak > 0
        ? `opens with ${move.amount} damage and ${move.weak} Weak`
        : `opens with ${move.amount} damage`;
    }
    if (move.kind === "block") {
      return `opens with ${move.amount} block`;
    }
    return `opens with +${move.amount} strength`;
  }

  private renderRemovePicker(): void {
    const column = document.createElement("div");
    column.className = "reward-column";

    const row = document.createElement("div");
    row.className = "reward-row";
    row.append(this.buildRewardTitle("CAST AWAY — PICK A CARD TO REMOVE FROM YOUR DECK"));

    const backButton = document.createElement("button");
    backButton.type = "button";
    backButton.className = "remove-back";
    backButton.setAttribute("aria-label", "Back to the rewards");
    backButton.textContent = "← Back";
    backButton.addEventListener("click", () => {
      this.removingCard = false;
      this.render();
    });
    row.append(backButton);

    this.game.deckCards.forEach((card, index) => {
      const button = this.buildCardButton(card, false);
      button.addEventListener("click", () => {
        if (this.game.removeCardFromDeck(index)) {
          this.removingCard = false;
          this.render();
        }
      });
      row.append(button);
    });

    column.append(row);
    this.elements.hand.append(column);
  }

  private renderUpgradePicker(): void {
    const column = document.createElement("div");
    column.className = "reward-column";

    const row = document.createElement("div");
    row.className = "reward-row";
    row.append(this.buildRewardTitle("UPGRADE — PICK A CARD TO FORGE ANEW"));

    const backButton = document.createElement("button");
    backButton.type = "button";
    backButton.className = "upgrade-back";
    backButton.setAttribute("aria-label", "Back to the rewards");
    backButton.textContent = "← Back";
    backButton.addEventListener("click", () => {
      this.upgradingCard = false;
      this.render();
    });
    row.append(backButton);

    this.game.deckCards.forEach((card, index) => {
      const button = this.buildCardButton(card, card.upgraded);
      button.addEventListener("click", () => {
        if (this.game.upgradeCardInDeck(index)) {
          this.upgradingCard = false;
          this.render();
        }
      });
      row.append(button);
    });

    column.append(row);
    this.elements.hand.append(column);
  }

  private buildRewardTitle(text: string): HTMLParagraphElement {
    const title = document.createElement("p");
    title.className = "reward-title";
    title.textContent = text;
    return title;
  }

  private buildCardButton(card: Card, disabled: boolean): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `playing-card ${card.type}${card.upgraded ? " upgraded" : ""}`;
    button.disabled = disabled;
    const upgradedNote = card.upgraded ? ", upgraded" : "";
    button.setAttribute("aria-label", `${card.name}${upgradedNote}, costs ${card.cost} energy. ${card.description}`);

    const cost = document.createElement("span");
    cost.className = "card-cost";
    cost.textContent = String(card.cost);
    const title = document.createElement("span");
    title.className = "card-title";
    title.textContent = card.upgraded ? `${card.name} +` : card.name;
    const art = document.createElement("span");
    art.className = "card-art";
    art.setAttribute("aria-hidden", "true");
    art.textContent = card.icon;
    const description = document.createElement("span");
    description.className = "card-description";
    description.textContent = card.description;
    button.append(cost, title, art, description);
    return button;
  }

  private playHitFeedback(enemyDamage: number, playerDelta: number): void {
    if (enemyDamage > 0) {
      this.spawnFloat(this.elements.enemyStage, `−${enemyDamage}`, "");
      this.pulse(this.elements.enemyFigure);
    }
    if (playerDelta < 0) {
      this.spawnFloat(this.elements.playerPanel, `−${-playerDelta}`, "player");
      this.pulse(this.elements.playerPanel);
    } else if (playerDelta > 0) {
      this.spawnFloat(this.elements.playerPanel, `+${playerDelta}`, "player");
    }
  }

  private markDrawnCards(previousHand: readonly Card[]): void {
    const remaining = new Map<Card, number>();
    for (const card of previousHand) {
      remaining.set(card, (remaining.get(card) ?? 0) + 1);
    }

    for (const card of this.game.hand) {
      const count = remaining.get(card) ?? 0;
      if (count === 0) {
        this.drawnCards.add(card);
      } else {
        remaining.set(card, count - 1);
      }
    }
  }

  private playCardFlight(card: HTMLButtonElement): void {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const from = card.getBoundingClientRect();
    const target = this.elements.enemyFigure.getBoundingClientRect();
    const flight = card.cloneNode(true) as HTMLButtonElement;
    flight.classList.remove("card-draw");
    flight.classList.add("card-flight");
    flight.setAttribute("aria-hidden", "true");
    flight.style.left = `${from.left}px`;
    flight.style.top = `${from.top}px`;
    flight.style.width = `${from.width}px`;
    flight.style.height = `${from.height}px`;
    flight.style.maxWidth = "none";
    flight.style.flex = "none";
    document.body.append(flight);

    const translateX = target.left + target.width / 2 - from.left - from.width / 2;
    const translateY = target.top + target.height / 2 - from.top - from.height / 2;
    const animation = flight.animate(
      [
        { transform: "translate(0, 0) scale(1) rotate(0)", opacity: 1 },
        { transform: `translate(${translateX}px, ${translateY}px) scale(0.35) rotate(-8deg)`, opacity: 0 }
      ],
      { duration: 420, easing: "cubic-bezier(0.2, 0.75, 0.3, 1)" }
    );
    animation.onfinish = () => flight.remove();
  }

  private playEnemyMoveFeedback(move: "attack" | "block" | "strength"): void {
    const className = {
      attack: "enemy-attack",
      block: "enemy-guard",
      strength: "enemy-power"
    }[move];
    this.elements.enemyFigure.classList.remove(className);
    void this.elements.enemyFigure.offsetWidth;
    this.elements.enemyFigure.classList.add(className);
    window.setTimeout(() => {
      this.elements.enemyFigure.classList.remove(className);
    }, 600);
  }

  private spawnFloat(container: HTMLElement, text: string, extraClass: string): void {
    const float = document.createElement("span");
    float.className = `float-dmg${extraClass ? ` ${extraClass}` : ""}`;
    float.setAttribute("aria-hidden", "true");
    float.textContent = text;
    container.append(float);
    window.setTimeout(() => {
      float.remove();
    }, 1000);
  }

  private pulse(element: HTMLElement): void {
    element.classList.remove("hit");
    void element.offsetWidth;
    element.classList.add("hit");
    window.setTimeout(() => {
      element.classList.remove("hit");
    }, 400);
  }
}