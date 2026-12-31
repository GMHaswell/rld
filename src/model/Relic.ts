import relicData from "../data/relics.json";
import type { Game } from "../game/Game.js";
import { GAME_EVENTS, type GameEvent, type GameEventDispatcher } from "../game/GameEventDispatcher.js";
import type { Card } from "./Card.js";

export type RelicEffectKind =
  | "energyLimit"
  | "healAfterVictory"
  | "blockAtTurnStart"
  | "maxHealth"
  | "drawOnSkill"
  | "attackBonus"
  | "damageOnPlay"
  | "drawAtTurnStart";

/** The game moments at which a relic effect can proc. */
export type RelicTrigger = GameEvent;

export interface RelicEffect {
  kind: RelicEffectKind;
  amount: number;
}

/** Facts about the moment a relic effect procs. */
export interface RelicProcContext {
  /** The card that was just played. Present for `onCardPlay`. */
  card?: Card;
  /** The damage about to be dealt to the enemy, which effects may adjust. Present for `onDamageDealt`. */
  amount?: number;
}

interface RelicDefinition {
  id: string;
  name: string;
  icon: string;
  description: string;
  triggers: RelicTrigger[];
  effect: RelicEffect;
}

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

function isRelicEffectKind(value: string): value is RelicEffectKind {
  return value === "energyLimit"
    || value === "healAfterVictory"
    || value === "blockAtTurnStart"
    || value === "maxHealth"
    || value === "drawOnSkill"
    || value === "attackBonus"
    || value === "damageOnPlay"
    || value === "drawAtTurnStart";
}

function isRelicTrigger(value: string): value is RelicTrigger {
  return (GAME_EVENTS as readonly string[]).includes(value);
}

function parseRelicDefinition(value: unknown, index: number): RelicDefinition {
  const context = `relics[${index}]`;
  if (!isRecord(value) || !isRecord(value.effect)) {
    throw new Error(`${context} and its effect must be objects.`);
  }

  const rawTriggers = value.triggers;
  if (!Array.isArray(rawTriggers) || rawTriggers.length === 0) {
    throw new Error(`${context}.triggers must be a non-empty array of trigger names.`);
  }
  const triggers: RelicTrigger[] = [];
  for (const raw of rawTriggers) {
    if (typeof raw !== "string" || !isRelicTrigger(raw)) {
      throw new Error(`${context}.triggers contains an unsupported trigger.`);
    }
    if (triggers.includes(raw)) {
      throw new Error(`${context}.triggers lists "${raw}" more than once.`);
    }
    triggers.push(raw);
  }

  const kind = readString(value.effect, "kind", `${context}.effect`);
  if (!isRelicEffectKind(kind)) {
    throw new Error(`${context}.effect.kind "${kind}" is not supported.`);
  }

  const amount = value.effect.amount;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0) {
    throw new Error(`${context}.effect.amount must be a positive integer.`);
  }

  return {
    id: readString(value, "id", context),
    name: readString(value, "name", context),
    icon: readString(value, "icon", context),
    description: readString(value, "description", context),
    triggers,
    effect: { kind, amount }
  };
}

function parseRelicDefinitions(value: unknown): RelicDefinition[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("Relic data must be a non-empty array.");
  }

  const ids = new Set<string>();
  return value.map((item: unknown, index: number) => {
    const definition = parseRelicDefinition(item, index);
    if (ids.has(definition.id)) {
      throw new Error(`Relic ID "${definition.id}" is defined more than once.`);
    }
    ids.add(definition.id);
    return definition;
  });
}

const relicDefinitions = parseRelicDefinitions(relicData);

export class Relic {
  public readonly id: string;
  public readonly name: string;
  public readonly icon: string;
  public readonly description: string;
  public readonly triggers: readonly RelicTrigger[];
  public readonly effect: RelicEffect;

  /** Per-turn state for the first-skill proc; reset on `onTurnStart`. */
  private firstSkillDrawn = false;

  public constructor(definition: RelicDefinition) {
    this.id = definition.id;
    this.name = definition.name;
    this.icon = definition.icon;
    this.description = definition.description;
    this.triggers = [...definition.triggers];
    this.effect = definition.effect;
  }

  public hasTrigger(trigger: RelicTrigger): boolean {
    return this.triggers.includes(trigger);
  }

  public subscribe(dispatcher: GameEventDispatcher, game: Game): () => void {
    const unsubscribe = this.triggers.map(trigger => {
      switch (trigger) {
        case "onAcquire":
          return dispatcher.subscribe(trigger, ({ relic }) =>
            relic === this ? this.proc(trigger, game, {}) : null
          );
        case "onTurnStart":
        case "onEnemyDefeated":
          return dispatcher.subscribe(trigger, () => this.proc(trigger, game, {}));
        case "onCardPlay":
          return dispatcher.subscribe(trigger, ({ card }) =>
            this.proc(trigger, game, { card })
          );
        case "onDamageDealt":
          return dispatcher.subscribe(trigger, context =>
            this.proc(trigger, game, context)
          );
      }
    });

    return () => {
      for (const unsubscribeOne of unsubscribe) {
        unsubscribeOne();
      }
    };
  }

  /**
   * Procs this relic's effect for the given trigger. Returns a short message
   * fragment for the game to show, or null when there is nothing to say.
   */
  public proc(trigger: RelicTrigger, game: Game, context: RelicProcContext): string | null {
    if (!this.hasTrigger(trigger)) {
      return null;
    }

    switch (this.effect.kind) {
      case "energyLimit": {
        game.increaseEnergyLimit(this.effect.amount);
        return null;
      }
      case "maxHealth": {
        game.increaseMaxHealth(this.effect.amount);
        return null;
      }
      case "blockAtTurnStart": {
        game.gainBlock(this.effect.amount);
        return null;
      }
      case "healAfterVictory": {
        const healed = game.healPlayer(this.effect.amount);
        return healed > 0 ? `The ${this.name} knits your wounds (+${healed} HP).` : null;
      }
      case "drawOnSkill": {
        if (trigger === "onTurnStart") {
          this.firstSkillDrawn = false;
          return null;
        }
        if (trigger !== "onCardPlay" || context.card?.type !== "skill" || this.firstSkillDrawn) {
          return null;
        }
        this.firstSkillDrawn = true;
        game.drawCards(this.effect.amount);
        return `${this.name} draws a card.`;
      }
      case "attackBonus": {
        if (context.amount !== undefined) {
          context.amount += this.effect.amount;
        }
        return null;
      }
      case "damageOnPlay": {
        game.directDamageEnemy(this.effect.amount);
        return `${this.name} deals ${this.effect.amount} damage.`;
      }
      case "drawAtTurnStart": {
        game.drawCards(this.effect.amount);
        return `${this.name} draws ${this.effect.amount} card${this.effect.amount > 1 ? "s" : ""}.`;
      }
    }
  }
}

/** One fresh copy of every relic the archive can offer between fights. */
export function createRelicPool(): Relic[] {
  return relicDefinitions.map(definition => new Relic(definition));
}