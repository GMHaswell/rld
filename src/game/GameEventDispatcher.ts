import type { Card } from "../model/Card.js";
import type { Relic } from "../model/Relic.js";

export const GAME_EVENTS = [
  "onAcquire",
  "onTurnStart",
  "onCardPlay",
  "onEnemyDefeated",
  "onDamageDealt"
] as const;

export type GameEvent = (typeof GAME_EVENTS)[number];

export interface GameEventPayloads {
  onAcquire: { relic: Relic };
  onTurnStart: undefined;
  onCardPlay: { card: Card };
  onEnemyDefeated: undefined;
  onDamageDealt: { amount: number };
}

type GameEventListener<Event extends GameEvent> =
  (payload: GameEventPayloads[Event]) => string | null | undefined;

export class GameEventDispatcher {
  private readonly listeners: {
    [Event in GameEvent]: Set<GameEventListener<Event>>;
  } = {
    onAcquire: new Set(),
    onTurnStart: new Set(),
    onCardPlay: new Set(),
    onEnemyDefeated: new Set(),
    onDamageDealt: new Set()
  };

  public subscribe<Event extends GameEvent>(
    event: Event,
    listener: GameEventListener<Event>
  ): () => void {
    this.listeners[event].add(listener);
    return () => this.listeners[event].delete(listener);
  }

  public dispatch<Event extends GameEvent>(
    event: Event,
    payload: GameEventPayloads[Event]
  ): string[] {
    const notes: string[] = [];
    for (const listener of [...this.listeners[event]]) {
      const note = listener(payload);
      if (note) {
        notes.push(note);
      }
    }
    return notes;
  }

  public clear(): void {
    for (const event of GAME_EVENTS) {
      this.listeners[event].clear();
    }
  }
}
