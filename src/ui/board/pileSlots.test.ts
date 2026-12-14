import { makeCard } from '../../testing/fixtures';
import { PILE_LAYOUT } from './layout';
import { pileSlots } from './pileSlots';

const a = makeCard();
const b = makeCard();

describe('pileSlots', () => {
  test('裏向きの top 表示（山札）は 1 枚の裏面、空なら空き枠', () => {
    expect(pileSlots('deck', { count: 45, cards: null }, PILE_LAYOUT.deck)).toEqual([{ key: 'deck-hidden-0', card: 'hidden' }]);
    expect(pileSlots('deck', { count: 0, cards: null }, PILE_LAYOUT.deck)).toEqual([{ key: 'deck-empty', card: null }]);
  });

  test('裏向きの fan 表示（相手の手札）は枚数ぶんの裏面で、key は位置', () => {
    expect(pileSlots('hand', { count: 3, cards: null }, PILE_LAYOUT.hand).map((s) => s.key)).toEqual(['hand-hidden-0', 'hand-hidden-1', 'hand-hidden-2']);
  });

  test('表向きの top 表示は一番上（index 0）だけ', () => {
    expect(pileSlots('waitingRoom', { count: 2, cards: [a, b] }, PILE_LAYOUT.waitingRoom)).toEqual([{ key: a.instanceId, card: a }]);
  });

  test('クロックは古い順（データの逆順）に並べる', () => {
    expect(pileSlots('clock', { count: 2, cards: [a, b] }, PILE_LAYOUT.clock).map((s) => s.card)).toEqual([b, a]);
  });

  test('表向きの空のゾーンは空き枠 1 つ（fan 表示では描画側で除く）', () => {
    expect(pileSlots('hand', { count: 0, cards: [] }, PILE_LAYOUT.hand)).toEqual([{ key: 'hand-empty', card: null }]);
  });
});
