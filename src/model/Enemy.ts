import enemyData from "../data/enemies.json";

export type EnemyMoveKind = "attack" | "block" | "strength";

export type Difficulty = "normal" | "hard";

export interface EnemyMove {
  kind: EnemyMoveKind;
  amount: number;
  weak: number;
}

interface EnemyDefinition {
  name: string;
  icon: string;
  maxHealth: number;
  moves: EnemyMove[];
}

const MOVE_KINDS: readonly EnemyMoveKind[] = ["attack", "block", "strength"];

const DIFFICULTY_SCALES: Record<Difficulty, number> = { normal: 1, hard: 1.2 };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(record: Record<string, unknown>, key: string, context: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${context}.${key} must be a non-empty string.`);
  }
  return value;
}

function readPositiveInteger(record: Record<string, unknown>, key: string, context: string): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new Error(`${context}.${key} must be a positive integer.`);
  }
  return value;
}

function readMove(value: unknown, context: string): EnemyMove {
  if (!isRecord(value)) {
    throw new Error(`${context} must be an object.`);
  }
  const kind = readString(value, "kind", context) as EnemyMoveKind;
  if (!MOVE_KINDS.includes(kind)) {
    throw new Error(`${context}.kind must be one of ${MOVE_KINDS.join(", ")}.`);
  }
  return {
    kind,
    amount: readPositiveInteger(value, "amount", context),
    weak: typeof value.weak === "number" && Number.isInteger(value.weak) && value.weak >= 0
      ? value.weak
      : 0
  };
}

function parseEnemyDefinitions(value: unknown): EnemyDefinition[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("Enemy data must be a non-empty array.");
  }

  return value.map((item: unknown, index: number) => {
    const context = `enemies[${index}]`;
    if (!isRecord(item)) {
      throw new Error(`${context} must be an object.`);
    }
    if (!Array.isArray(item.moves) || item.moves.length === 0) {
      throw new Error(`${context}.moves must be a non-empty array.`);
    }
    return {
      name: readString(item, "name", context),
      icon: readString(item, "icon", context),
      maxHealth: readPositiveInteger(item, "maxHealth", context),
      moves: item.moves.map((move, moveIndex) => readMove(move, `${context}.moves[${moveIndex}]`))
    };
  });
}

const enemyDefinitions = parseEnemyDefinitions(enemyData);

export class Enemy {
  private currentHealth: number;
  private weakStacks = 0;
  private moveIndex = 0;
  private currentBlock = 0;
  private currentStrength = 0;
  private poisonStacks = 0;

  public readonly name: string;
  public readonly icon: string;
  public readonly maxHealth: number;
  public readonly moves: readonly EnemyMove[];

  public constructor(definition: EnemyDefinition, difficulty: Difficulty = "normal") {
    const scale = DIFFICULTY_SCALES[difficulty];
    const maxHealth = Math.round(definition.maxHealth * scale);
    this.name = definition.name;
    this.icon = definition.icon;
    this.maxHealth = maxHealth;
    this.moves = definition.moves.map(move =>
      move.kind === "attack"
        ? { ...move, amount: Math.round(move.amount * scale) }
        : { ...move });
    this.currentHealth = maxHealth;
  }

  public get health(): number {
    return this.currentHealth;
  }

  public get isDefeated(): boolean {
    return this.currentHealth === 0;
  }

  public get weakLevels(): number {
    return this.weakStacks;
  }

  public get block(): number {
    return this.currentBlock;
  }

  public get strength(): number {
    return this.currentStrength;
  }

  public get poison(): number {
    return this.poisonStacks;
  }

  public get nextMove(): EnemyMove {
    const move = this.moves[this.moveIndex];
    if (!move) {
      throw new Error(`${this.name} has no moves.`);
    }
    return move;
  }

  /** Damage this move would deal after strength and weak. */
  public damageForMove(move: EnemyMove): number {
    if (move.kind !== "attack") {
      return 0;
    }
    return Math.max(0, move.amount + this.strength - this.weakStacks * 2);
  }

  /** Advances to the next move, applying its self effects, and returns the move played. */
  public takeMove(): EnemyMove {
    const move = this.nextMove;
    this.moveIndex = (this.moveIndex + 1) % this.moves.length;
    if (move.kind === "block") {
      this.currentBlock += move.amount;
    } else if (move.kind === "strength") {
      this.currentStrength += move.amount;
    }
    return move;
  }

  /** Enemy block resets at the start of its turn. */
  public resetBlock(): void {
    this.currentBlock = 0;
  }

  public takeDamage(amount: number): void {
    const absorbed = Math.min(this.currentBlock, amount);
    this.currentBlock -= absorbed;
    this.currentHealth = Math.max(0, this.currentHealth - (amount - absorbed));
  }

  /**
   * Reduces the enemy's health by the specified amount, bypasses block.
   * @param amount 
   */
  public loseHealth(amount: number): void {
    this.currentHealth = Math.max(0, this.currentHealth - amount);
  }

  public applyWeak(levels: number): void {
    this.weakStacks = Math.min(3, this.weakStacks + levels);
  }

  public reduceWeak(): void {
    this.weakStacks = Math.max(0, this.weakStacks - 1);
  }

  /** Adds to the venom seeping into the enemy. */
  public applyPoison(levels: number): void {
    this.poisonStacks += levels;
  }

  public reducePoison(): void {
    this.poisonStacks = Math.max(0, this.poisonStacks - 1);
  }
}

export function createEncounters(difficulty: Difficulty = "normal"): Enemy[] {
  return enemyDefinitions.map(definition => new Enemy(definition, difficulty));
}
