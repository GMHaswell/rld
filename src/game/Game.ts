import { createRewardPool, createStarterDeck, type Card } from "../model/Card.js";
import { createEncounters, type Difficulty, type Enemy } from "../model/Enemy.js";
import { createRelicPool, type Relic, type RelicProcContext, type RelicTrigger } from "../model/Relic.js";

export type GamePhase = "player" | "enemy" | "reward" | "encounter" | "won" | "lost";

export interface Reward {
  cards: Card[];
  relics: Relic[];
  pickedCard: boolean;
  pickedRelic: boolean;
}

export interface RunStats {
  damageDealt: number;
  damageTaken: number;
  cardsPlayed: number;
  cardsRemoved: number;
  cardsUpgraded: number;
}

export class Game {
  private readonly runDifficulty: Difficulty;
  private playerHealth = 60;
  private maxPlayerHealth = 60;
  private playerBlock = 0;
  private playerWeakStacks = 0;
  private strengthPoints = 0;
  private energy = 3;
  private maxEnergy = 3;
  private turnNumber = 1;
  private currentEncounter = 0;
  private encounters: Enemy[] = [];
  private drawStack: Card[] = [];
  private discardStack: Card[] = [];
  private handCards: Card[] = [];
  private currentPhase: GamePhase = "player";
  private currentMessage = "A presence stirs in the dark.";
  private currentStatus = "A short journey begins";
  private rewardState: Reward | null = null;
  private pathOptions: Enemy[] = [];
  private ownedRelics: Relic[] = [];
  private runStats: RunStats = { damageDealt: 0, damageTaken: 0, cardsPlayed: 0, cardsRemoved: 0, cardsUpgraded: 0 };

  public constructor(difficulty: Difficulty = "normal") {
    this.runDifficulty = difficulty;
    this.startNewRun();
  }

  public get difficulty(): Difficulty {
    return this.runDifficulty;
  }

  public get health(): number {
    return this.playerHealth;
  }

  public get maxHealth(): number {
    return this.maxPlayerHealth;
  }

  public get block(): number {
    return this.playerBlock;
  }

  public get playerWeak(): number {
    return this.playerWeakStacks;
  }

  public get playerStrength(): number {
    return this.strengthPoints;
  }

  public get currentEnergy(): number {
    return this.energy;
  }

  public get energyLimit(): number {
    return this.maxEnergy;
  }

  public get turn(): number {
    return this.turnNumber;
  }

  public get encounterNumber(): number {
    return this.currentEncounter + 1;
  }

  public get encounterCount(): number {
    return this.encounters.length;
  }

  public get enemy(): Enemy {
    const enemy = this.encounters[this.currentEncounter];
    if (!enemy) {
      throw new Error("The current encounter is missing.");
    }
    return enemy;
  }

  public get phase(): GamePhase {
    return this.currentPhase;
  }

  public get message(): string {
    return this.currentMessage;
  }

  public get status(): string {
    return this.currentStatus;
  }

  public get hand(): readonly Card[] {
    return this.handCards;
  }

  public get drawPileCount(): number {
    return this.drawStack.length;
  }

  public get discardPileCount(): number {
    return this.discardStack.length;
  }

  public get drawPile(): readonly Card[] {
    return this.drawStack;
  }

  public get discardPile(): readonly Card[] {
    return this.discardStack;
  }

  public get deckCount(): number {
    return this.drawStack.length + this.handCards.length + this.discardStack.length;
  }

  /** Every card currently in the deck, in draw, hand, and discard order. */
  public get deckCards(): readonly Card[] {
    return [...this.drawStack, ...this.handCards, ...this.discardStack];
  }

  public get reward(): Reward | null {
    return this.rewardState;
  }

  /** The two encounters the player is currently offered as the next fight. */
  public get encounterOptions(): readonly Enemy[] {
    return this.pathOptions;
  }

  public get relics(): readonly Relic[] {
    return this.ownedRelics;
  }

  public get stats(): RunStats {
    return this.runStats;
  }

  public startNewRun(): void {
    this.maxPlayerHealth = 60;
    this.maxEnergy = 3;
    this.playerHealth = this.maxPlayerHealth;
    this.playerBlock = 0;
    this.playerWeakStacks = 0;
    this.strengthPoints = 0;
    this.energy = this.maxEnergy;
    this.turnNumber = 1;
    this.currentEncounter = 0;
    this.encounters = createEncounters(this.runDifficulty);
    this.drawStack = this.shuffle(createStarterDeck());
    this.discardStack = [];
    this.handCards = [];
    this.currentPhase = "player";
    this.currentMessage = "A presence stirs in the dark.";
    this.currentStatus = "A short journey begins";
    this.rewardState = null;
    this.pathOptions = [];
    this.ownedRelics = [];
    this.runStats = { damageDealt: 0, damageTaken: 0, cardsPlayed: 0, cardsRemoved: 0, cardsUpgraded: 0 };
    this.drawCards(5);
  }

  public playCard(handIndex: number): boolean {
    if (this.currentPhase !== "player") {
      return false;
    }

    const card = this.handCards[handIndex];
    if (!card || this.energy < card.cost) {
      return false;
    }

    this.handCards.splice(handIndex, 1);
    this.energy -= card.cost;
    let cardMessage = card.play(this);
    this.discardStack.push(card);
    this.runStats.cardsPlayed += 1;

    const notes = this.fireRelicTrigger("onCardPlay", { card });
    for (const note of notes) {
      cardMessage += ` ${note}`;
    }

    if (this.enemy.isDefeated) {
      this.defeatEnemy();
    } else {
      this.currentMessage = cardMessage;
    }
    return true;
  }

  public endTurn(): boolean {
    if (this.currentPhase !== "player") {
      return false;
    }

    this.currentPhase = "enemy";
    this.discardHand();
    this.reducePlayerWeak();

    this.enemy.resetBlock();
    const move = this.enemy.takeMove();
    let message: string;

    if (move.kind === "attack") {
      const incomingDamage = this.enemy.damageForMove(move);
      const blocked = Math.min(this.playerBlock, incomingDamage);
      const damageTaken = incomingDamage - blocked;
      this.playerBlock -= blocked;
      this.playerHealth = Math.max(0, this.playerHealth - damageTaken);
      this.runStats.damageTaken += damageTaken;
      if (move.weak > 0) {
        this.applyWeakToPlayer(move.weak);
      }
      message = blocked > 0
        ? `${this.enemy.name} strikes for ${incomingDamage}. Your block absorbs ${blocked}.`
        : `${this.enemy.name} strikes for ${incomingDamage} damage.`;
    } else if (move.kind === "block") {
      message = `${this.enemy.name} bristles with ${move.amount} block.`;
    } else {
      message = `${this.enemy.name} grows stronger (+${move.amount} strength).`;
    }
    this.enemy.reduceWeak();

    if (this.playerHealth === 0) {
      this.currentPhase = "lost";
      this.currentMessage = "You fall beneath the archive's weight. The journey ends.";
      this.currentStatus = "JOURNEY ENDED";
      return true;
    }

    // Venom seeps in at the end of the enemy turn, then fades by one.
    if (this.enemy.poison > 0) {
      const poisonDamage = this.enemy.poison;
      this.enemy.loseHealth(poisonDamage);
      this.enemy.reducePoison();
      this.runStats.damageDealt += poisonDamage;
      message += ` Venom seeps for ${poisonDamage} damage.`;
      if (this.enemy.isDefeated) {
        this.currentMessage = message;
        this.defeatEnemy();
        return true;
      }
    }

    this.currentMessage = message;
    this.beginPlayerTurn();
    return true;
  }

  /** Applies an attack's damage, including relic bonuses. Returns the damage actually dealt. */
  public damageEnemy(baseAmount: number): number {
    const weakPenalty = this.playerWeakStacks * 2;
    const context: RelicProcContext = { amount: baseAmount + this.strengthPoints };
    this.fireRelicTrigger("onDamageDealt", context);
    const amount = Math.max(0, (context.amount ?? baseAmount) - weakPenalty);
    this.enemy.takeDamage(amount);
    this.runStats.damageDealt += amount;
    if (this.enemy.isDefeated && this.currentPhase === "player") {
      this.defeatEnemy();
    }
    return amount;
  }

  /**
   * Deals direct damage to the enemy, bypassing any blocking or other defenses.
   * @param amount 
   * @returns 
   */
  public directDamageEnemy(amount: number): number {
    this.enemy.loseHealth(amount);
    this.runStats.damageDealt += amount;
    return amount;
  }

  public gainBlock(amount: number): void {
    this.playerBlock += amount;
  }

  public healPlayer(amount: number): number {
    const healed = Math.min(this.maxPlayerHealth, this.playerHealth + amount) - this.playerHealth;
    this.playerHealth += healed;
    return healed;
  }

  public gainEnergy(amount: number): void {
    this.energy += amount;
  }

  public weakenEnemy(levels: number): void {
    this.enemy.applyWeak(levels);
  }

  /** Strength permanently boosts every one of the player's attacks. */
  public gainStrength(amount: number): void {
    this.strengthPoints += amount;
  }

  public poisonEnemy(levels: number): void {
    this.enemy.applyPoison(levels);
  }

  public applyWeakToPlayer(levels: number): void {
    this.playerWeakStacks = Math.min(3, this.playerWeakStacks + levels);
  }

  public reducePlayerWeak(): void {
    this.playerWeakStacks = Math.max(0, this.playerWeakStacks - 1);
  }

  public drawCards(amount: number): void {
    for (let count = 0; count < amount; count += 1) {
      if (this.drawStack.length === 0 && this.discardStack.length > 0) {
        this.drawStack = this.shuffle(this.discardStack.splice(0));
      }

      const card = this.drawStack.pop();
      if (!card) {
        break;
      }
      this.handCards.push(card);
    }
  }

  public registerRelic(relic: Relic): void {
    this.ownedRelics.push(relic);
  }

  public hasRelic(id: string): boolean {
    return this.ownedRelics.some(relic => relic.id === id);
  }

  /**
   * Procs every owned relic that listens to `trigger`, in the order the
   * relics were acquired. Returns the message fragments the relics produced.
   */
  private fireRelicTrigger(trigger: RelicTrigger, context: RelicProcContext = {}): string[] {
    const notes: string[] = [];
    for (const relic of this.ownedRelics) {
      if (!relic.hasTrigger(trigger)) {
        continue;
      }
      const note = relic.proc(trigger, this, context);
      if (note) {
        notes.push(note);
      }
    }
    return notes;
  }

  /** Installs a claimed relic and fires its one-time `onAcquire` effect. */
  private installRelic(relic: Relic): void {
    this.registerRelic(relic);
    relic.proc("onAcquire", this, {});
  }

  public increaseEnergyLimit(amount: number): void {
    this.maxEnergy += amount;
  }

  public increaseMaxHealth(amount: number): void {
    this.maxPlayerHealth += amount;
    this.playerHealth += amount;
  }

  public applyRewardCard(index: number): boolean {
    const reward = this.rewardState;
    if (!reward || reward.pickedCard) {
      return false;
    }

    const card = reward.cards[index];
    if (!card) {
      return false;
    }

    reward.pickedCard = true;
    this.drawStack.push(card);
    this.currentMessage = `You take ${card.name} with you.`;
    this.finishRewardIfReady();
    return true;
  }

  public restAtFight(): boolean {
    const reward = this.rewardState;
    if (!reward || reward.pickedCard) {
      return false;
    }

    reward.pickedCard = true;
    const healed = this.healPlayer(12);
    this.currentMessage = healed > 0
      ? `You rest by the embers and recover ${healed} HP.`
      : "You rest by the embers, already whole.";
    this.finishRewardIfReady();
    return true;
  }

  public removeCardFromDeck(deckIndex: number): boolean {
    const reward = this.rewardState;
    if (!reward || reward.pickedCard) {
      return false;
    }

    const card = this.deckCards[deckIndex];
    if (!card) {
      return false;
    }

    this.removeFromPile(this.drawStack, card);
    this.removeFromPile(this.handCards, card);
    this.removeFromPile(this.discardStack, card);
    reward.pickedCard = true;
    this.runStats.cardsRemoved += 1;
    this.currentMessage = `You cast ${card.name} away. It is gone for good.`;
    this.finishRewardIfReady();
    return true;
  }

  private removeFromPile(pile: Card[], card: Card): void {
    const index = pile.indexOf(card);
    if (index !== -1) {
      pile.splice(index, 1);
    }
  }

  public upgradeCardInDeck(deckIndex: number): boolean {
    const reward = this.rewardState;
    if (!reward || reward.pickedCard) {
      return false;
    }

    const card = this.deckCards[deckIndex];
    if (!card || card.upgraded) {
      return false;
    }

    const upgraded = card.upgradedCopy();
    this.replaceInPile(this.drawStack, card, upgraded);
    this.replaceInPile(this.handCards, card, upgraded);
    this.replaceInPile(this.discardStack, card, upgraded);
    reward.pickedCard = true;
    this.runStats.cardsUpgraded += 1;
    this.currentMessage = `You forge ${card.name} anew. Its power grows.`;
    this.finishRewardIfReady();
    return true;
  }

  private replaceInPile(pile: Card[], oldCard: Card, newCard: Card): void {
    const index = pile.indexOf(oldCard);
    if (index !== -1) {
      pile[index] = newCard;
    }
  }

  public applyRewardRelic(index: number): boolean {
    const reward = this.rewardState;
    if (!reward || reward.pickedRelic) {
      return false;
    }

    const relic = reward.relics[index];
    if (!relic) {
      return false;
    }

    reward.pickedRelic = true;
    this.installRelic(relic);
    this.currentMessage = `You claim the ${relic.name}. ${relic.description}`;
    this.finishRewardIfReady();
    return true;
  }

  private finishRewardIfReady(): void {
    const reward = this.rewardState;
    if (!reward || !reward.pickedCard || !reward.pickedRelic) {
      return;
    }

    this.rewardState = null;

    const first = this.encounters[this.currentEncounter + 1];
    const second = this.encounters[this.currentEncounter + 2];
    if (first && second) {
      this.pathOptions = [first, second];
      this.currentPhase = "encounter";
      this.currentStatus = "CHOOSE YOUR PATH";
      this.currentMessage = "The archive shifts. Choose your next encounter.";
      return;
    }

    this.pathOptions = [];
    this.advanceToNextEncounter();
  }

  private advanceToNextEncounter(): void {
    this.currentEncounter += 1;
    this.currentMessage = `${this.enemy.name} approaches from the dark.`;
    this.currentStatus = `ENCOUNTER ${String(this.encounterNumber).padStart(2, "0")} OF ${String(this.encounterCount).padStart(2, "0")}`;
    this.beginPlayerTurn();
  }

  /**
   * Starts the chosen encounter, moving it to just after the current one in the
   * queue. The unchosen encounter keeps its place and is fought later, in
   * order. Returns false when no choice is currently offered.
   */
  public chooseNextEncounter(index: number): boolean {
    if (this.currentPhase !== "encounter") {
      return false;
    }

    const candidate = this.pathOptions[index];
    if (!candidate) {
      return false;
    }

    const toIndex = this.currentEncounter + 1;
    const fromIndex = this.encounters.indexOf(candidate);
    if (fromIndex === -1) {
      return false;
    }
    if (fromIndex !== toIndex) {
      this.encounters.splice(fromIndex, 1);
      this.encounters.splice(toIndex, 0, candidate);
    }

    this.pathOptions = [];
    this.advanceToNextEncounter();
    return true;
  }

  private createReward(): Reward {
    const cardCount = this.runDifficulty === "hard" ? 2 : 3;
    const cards = this.shuffle(createRewardPool()).slice(0, cardCount);
    const relics = this.shuffle(createRelicPool())
      .filter(relic => this.ownedRelics.every(owned => owned.id !== relic.id))
      .slice(0, 3);
    return { cards, relics, pickedCard: false, pickedRelic: false };
  }

  private defeatEnemy(): void {
    // "enemy" covers foes finishing themselves off with poison.
    if (this.currentPhase !== "player" && this.currentPhase !== "enemy") {
      return;
    }

    if (this.currentEncounter === this.encounters.length - 1) {
      this.currentPhase = "won";
      this.currentMessage = "The archive falls silent. You have prevailed.";
      this.currentStatus = "JOURNEY COMPLETE";
      return;
    }

    const defeatedName = this.enemy.name;
    this.rewardState = this.createReward();
    this.currentPhase = "reward";
    this.currentStatus = "CLAIM YOUR REWARDS";

    const notes = this.fireRelicTrigger("onEnemyDefeated");
    this.currentMessage = notes.length > 0
      ? `${defeatedName} falls. ${notes.join(" ")}`
      : `${defeatedName} falls. Claim your rewards before the next foe finds you.`;
  }

  private beginPlayerTurn(): void {
    this.turnNumber += 1;
    this.playerBlock = 0;
    this.energy = this.maxEnergy;
    this.fireRelicTrigger("onTurnStart");
    this.discardHand();
    this.drawCards(5);
    this.currentPhase = "player";
  }

  private discardHand(): void {
    this.discardStack.push(...this.handCards);
    this.handCards = [];
  }

  private shuffle<T>(items: T[]): T[] {
    for (let index = items.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      const current = items[index];
      const swap = items[swapIndex];
      if (current && swap) {
        items[index] = swap;
        items[swapIndex] = current;
      }
    }
    return items;
  }
}