import type { PileZone } from '../../core/board';
import type { Card } from '../../core/card';
import type { PileView } from '../../core/view';
import type { PileLayout } from './layout';

/** 描く 1 枚: 表向きのカード、裏向き（hidden）、空き枠（empty） */
export type Slot = { key: string; card: Card } | { key: string; card: 'hidden' } | { key: string; card: null };

/** データは index 0 が一番上（最新）。裏向きのゾーンは ID がないので位置を key にする */
export function pileSlots(zone: PileZone, pile: PileView, layout: PileLayout): Slot[] {
  if (pile.cards === null) {
    const n = layout.display === 'top' ? Math.min(pile.count, 1) : pile.count;
    if (n === 0) return [{ key: `${zone}-empty`, card: null }];
    return Array.from({ length: n }, (_, i) => ({ key: `${zone}-hidden-${i}`, card: 'hidden' as const }));
  }
  const cards = layout.display === 'top' ? pile.cards.slice(0, 1) : layout.oldestFirst ? [...pile.cards].reverse() : pile.cards;
  if (cards.length === 0) return [{ key: `${zone}-empty`, card: null }];
  return cards.map((c) => ({ key: c.instanceId, card: c }));
}
