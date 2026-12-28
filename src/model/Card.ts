import cardCatalogData from "../data/cards.json";
import type { Game } from "../game/Game.js";

export type CardType = "attack" | "skill";

type CardEffect =
  | { kind: "damage"; amount: number }
  | { kind: "block"; amount: number }
  | { kind: "draw"; amount: number }
  | { kind: "heal"; amount: number }
  | { kind: "energy"; amount: number }
  | { kind: "weaken"; levels: number }
  | { kind: "poison"; levels: number }
  | { kind: "strength"; amount: number }
  | { kind: "multiHit"; hits: number; amount: number };

type CardEffectKind = CardEffect["kind"];

type CardUpgrade = Partial<Record<CardEffectKind, number>>;

type CardEffectKind = CardEffect["kind"];

type CardUpgrade = Partial<Record<CardEffectKind, number>>;

interface CardDefinition {
  id: string;
  name: string;
  cost: number;
  icon: string;
  description: string;
  effects: CardEffect[];
  message: string;
  upgrade: CardUpgrade;
}

interface CardCatalog {
  starterDeck: string[];
  rewardPool: string[];
  definitions: Map<string, CardDefinition>;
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

function readAmount(record: Record<string, unknown>, key: string, context: string): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(`${context}.${key} must be a non-negative integer.`);
  }
  return value;
}

function readTextAmount(match: RegExpExecArray, cardId: string, action: string): number {
  const value = match[1];
  const amount = value === undefined ? Number.NaN : Number(value);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error(`Card "${cardId}" has an invalid amount in "${action}".`);
  }
  return amount;
}

function parseAction(cardId: string, action: string): CardEffect {
  let match = /^Deal (\d+) damage$/i.exec(action);
  if (match) {
    return { kind: "damage", amount: readTextAmount(match, cardId, action) };
  }

  match = /^Gain (\d+) block$/i.exec(action);
  if (match) {
    return { kind: "block", amount: readTextAmount(match, cardId, action) };
  }

  match = /^Draw (\d+) cards?$/i.exec(action);
  if (match) {
    return { kind: "draw", amount: readTextAmount(match, cardId, action) };
  }

  match = /^Heal (\d+) HP$/i.exec(action);
  if (match) {
    return { kind: "heal", amount: readTextAmount(match, cardId, action) };
  }

  match = /^Gain (\d+) energy$/i.exec(action);
  if (match) {
    return { kind: "energy", amount: readTextAmount(match, cardId, action) };
  }

  match = /^Weaken (\d+)$/i.exec(action);
  if (match) {
    const reduction = readTextAmount(match, cardId, action);
    if (reduction % 2 !== 0) {
      throw new Error(`Card "${cardId}" weakens in 2-damage increments; "${action}" is unsupported.`);
    }
    return { kind: "weaken", levels: reduction / 2 };
  }

  match = /^Deal (\d+) damage (\d+) times?$/i.exec(action);
  if (match) {
    const hits = match[2];
    const hitCount = Number(hits);
    if (!Number.isSafeInteger(hitCount) || hitCount <= 0) {
      throw new Error(`Card "${cardId}" has an invalid hit count in "${action}".`);
    }
    return { kind: "multiHit", amount: readTextAmount(match, cardId, action), hits: hitCount };
  }

  match = /^Apply (\d+) poison$/i.exec(action);
  if (match) {
    return { kind: "poison", levels: readTextAmount(match, cardId, action) };
  }

  match = /^Gain (\d+) strength$/i.exec(action);
  if (match) {
    return { kind: "strength", amount: readTextAmount(match, cardId, action) };
  }

  throw new Error(`Card "${cardId}" has an unsupported action in its description: "${action}".`);
}

function parseDescription(cardId: string, description: string): CardEffect[] {
  const actions = description.split(".").map(action => action.trim()).filter(Boolean);
  if (actions.length === 0) {
    throw new Error(`Card "${cardId}" must describe at least one action.`);
  }
  return actions.map(action => parseAction(cardId, action));
}

const EFFECT_KINDS: readonly CardEffectKind[] = [
  "damage",
  "block",
  "draw",
  "heal",
  "energy",
  "weaken",
  "poison",
  "strength",
  "multiHit"
];

function readUpgrade(record: Record<string, unknown>, context: string): CardUpgrade {
  const raw = record["upgrade"];
  if (raw === undefined) {
    return {};
  }
  if (!isRecord(raw)) {
    throw new Error(`${context}.upgrade must be an object of effect boosts.`);
  }
  const upgrade: CardUpgrade = {};
  for (const [kind, amount] of Object.entries(raw)) {
    if (!EFFECT_KINDS.includes(kind as CardEffectKind)) {
      throw new Error(`${context}.upgrade has an unknown effect kind "${kind}".`);
    }
    if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0) {
      throw new Error(`${context}.upgrade.${kind} must be a positive integer.`);
    }
    upgrade[kind as CardEffectKind] = amount;
  }
  return upgrade;
}

function applyUpgrade(definition: CardDefinition): CardEffect[] {
  return definition.effects.map(effect => {
    const boost = definition.upgrade[effect.kind];
    if (boost === undefined) {
      return effect;
    }
    switch (effect.kind) {
      case "damage":
        return { kind: "damage", amount: effect.amount + boost };
      case "block":
        return { kind: "block", amount: effect.amount + boost };
      case "draw":
        return { kind: "draw", amount: effect.amount + boost };
      case "heal":
        return { kind: "heal", amount: effect.amount + boost };
      case "energy":
        return { kind: "energy", amount: effect.amount + boost };
      case "weaken":
        return { kind: "weaken", levels: effect.levels + boost };
      case "poison":
        return { kind: "poison", levels: effect.levels + boost };
      case "strength":
        return { kind: "strength", amount: effect.amount + boost };
      case "multiHit":
        // Upgrades grow the damage of every hit, not the hit count.
        return { kind: "multiHit", hits: effect.hits, amount: effect.amount + boost };
    }
  });
}

function describeEffects(effects: readonly CardEffect[]): string {
  return effects
    .map(effect => {
      switch (effect.kind) {
        case "damage":
          return `Deal ${effect.amount} damage.`;
        case "block":
          return `Gain ${effect.amount} block.`;
        case "draw":
          return `Draw ${effect.amount} card${effect.amount === 1 ? "" : "s"}.`;
        case "heal":
          return `Heal ${effect.amount} HP.`;
        case "energy":
          return `Gain ${effect.amount} energy.`;
        case "weaken":
          return `Weaken ${effect.levels * 2}.`;
        case "poison":
          return `Apply ${effect.levels} poison.`;
        case "strength":
          return `Gain ${effect.amount} strength.`;
        case "multiHit":
          return `Deal ${effect.amount} damage ${effect.hits} times.`;
      }
    })
    .join(" ");
}

function parseCard(value: unknown, index: number): CardDefinition {
  const context = `cards[${index}]`;
  if (!isRecord(value)) {
    throw new Error(`${context} must be an object.`);
  }

  const id = readString(value, "id", context);
  const description = readString(value, "description", context);
  return {
    id,
    name: readString(value, "name", context),
    cost: readAmount(value, "cost", context),
    icon: readString(value, "icon", context),
    description,
    effects: parseDescription(id, description),
    message: readString(value, "message", context),
    upgrade: readUpgrade(value, context)
  };
}

function parseIdList(value: unknown, key: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`Card catalog.${key} must be an array of card IDs.`);
  }
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id !== "string" || id.length === 0) {
      throw new Error(`Card catalog.${key} must contain only non-empty card IDs.`);
    }
    ids.push(id);
  }
  return ids;
}

function parseCardCatalog(value: unknown): CardCatalog {
  if (!isRecord(value) || !Array.isArray(value.cards)) {
    throw new Error("Card catalog must contain a cards array.");
  }

  const definitions = new Map<string, CardDefinition>();
  value.cards.forEach((item, index) => {
    const definition = parseCard(item, index);
    if (definitions.has(definition.id)) {
      throw new Error(`Card ID "${definition.id}" is defined more than once.`);
    }
    definitions.set(definition.id, definition);
  });

  const starterDeck = parseIdList(value.starterDeck, "starterDeck");
  const rewardPool = parseIdList(value.rewardPool, "rewardPool");
  for (const id of [...starterDeck, ...rewardPool]) {
    if (!definitions.has(id)) {
      throw new Error(`Card catalog references undefined card ID "${id}".`);
    }
  }
  return { starterDeck, rewardPool, definitions };
}

const cardCatalog = parseCardCatalog(cardCatalogData);

export class Card {
  public readonly id: string;
  public readonly name: string;
  public readonly cost: number;
  public readonly type: CardType;
  public readonly icon: string;
  public readonly description: string;
  public readonly upgraded: boolean;
  private readonly effects: readonly CardEffect[];

  public constructor(private readonly definition: CardDefinition, upgraded = false) {
    this.id = definition.id;
    this.name = definition.name;
    this.cost = definition.cost;
    this.type = definition.effects.some(effect =>
      effect.kind === "damage" || effect.kind === "multiHit"
    ) ? "attack" : "skill";
    this.icon = definition.icon;
    this.upgraded = upgraded;
    this.effects = upgraded ? applyUpgrade(definition) : definition.effects;
    this.description = upgraded ? describeEffects(this.effects) : definition.description;
  }

  /** A fresh upgraded copy of this card's definition. */
  public upgradedCopy(): Card {
    return new Card(this.definition, true);
  }

  public play(game: Game): string {
    const values: Record<string, number | string> = {};
    for (const effect of this.effects) {
      switch (effect.kind) {
        case "damage":
          this.addAmount(values, "damage", game.damageEnemy(effect.amount));
          break;
        case "block":
          game.gainBlock(effect.amount);
          this.addAmount(values, "block", effect.amount);
          break;
        case "draw":
          game.drawCards(effect.amount);
          this.addAmount(values, "draw", effect.amount);
          break;
        case "heal":
          this.addAmount(values, "healed", game.healPlayer(effect.amount));
          break;
        case "energy":
          game.gainEnergy(effect.amount);
          this.addAmount(values, "energy", effect.amount);
          break;
        case "weaken":
          game.weakenEnemy(effect.levels);
          break;
        case "poison":
          game.poisonEnemy(effect.levels);
          this.addAmount(values, "poison", effect.levels);
          break;
        case "strength":
          game.gainStrength(effect.amount);
          this.addAmount(values, "strength", effect.amount);
          break;
        case "multiHit": {
          let dealt = 0;
          for (let hit = 0; hit < effect.hits && !game.enemy.isDefeated; hit += 1) {
            dealt += game.damageEnemy(effect.amount);
          }
          this.addAmount(values, "damage", dealt);
          break;
        }
      }
    }

    const healed = values.healed;
    if (typeof healed === "number") {
      values.recovery = healed > 0 ? ` and restores ${healed} HP` : " — you are already whole";
    }
    return this.formatMessage(values);
  }

  private addAmount(values: Record<string, number | string>, key: string, amount: number): void {
    const current = values[key];
    values[key] = (typeof current === "number" ? current : 0) + amount;
  }

  private formatMessage(values: Record<string, number | string>): string {
    return this.definition.message.replace(/\{(\w+)\}/g, (_match, key: string) => {
      const value = values[key];
      if (value === undefined) {
        throw new Error(`Card "${this.id}" message references missing value "${key}".`);
      }
      return String(value);
    });
  }
}

function createCards(ids: readonly string[]): Card[] {
  return ids.map(id => {
    const definition = cardCatalog.definitions.get(id);
    if (!definition) {
      throw new Error(`Card "${id}" is missing from the card catalog.`);
    }
    return new Card(definition);
  });
}

export function createStarterDeck(): Card[] {
  return createCards(cardCatalog.starterDeck);
}

/** One fresh copy of every card the archive can offer between fights. */
export function createRewardPool(): Card[] {
  return createCards(cardCatalog.rewardPool);
}
