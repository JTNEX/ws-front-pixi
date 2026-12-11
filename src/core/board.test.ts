import { makeCard } from '../testing/fixtures';
import { applyMove, emptyBoard, type Board, type Move } from './board';

function boardWith(deckSize: number): Board {
  const b = emptyBoard();
  const deck = Array.from({ length: deckSize }, () => makeCard());
  return { ...b, 0: { ...b[0], piles: { ...b[0].piles, deck } } };
}

const mv = (from: Move['from'], to: Move['to'], seat: 0 | 1 = 0): Move => ({ seat, from, to });

describe('applyMove', () => {
  test('山から手札へ移動し、入力は変更しない', () => {
    const before = boardWith(3);
    const snapshot = JSON.stringify(before);
    const top = before[0].piles.deck[0];
    const r = applyMove(before, mv({ zone: 'deck', index: 0 }, { zone: 'hand', index: 0 }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value[0].piles.deck).toHaveLength(2);
    expect(r.value[0].piles.hand).toEqual([top]);
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(r.value[1]).toBe(before[1]); // 触っていない席は同一参照
  });

  test('挿入位置を尊重する', () => {
    const b = boardWith(3);
    const [a, , c] = b[0].piles.deck;
    const r = applyMove(b, mv({ zone: 'deck', index: 2 }, { zone: 'deck', index: 0 }));
    expect(r.ok && r.value[0].piles.deck[0]).toBe(c);
    expect(r.ok && r.value[0].piles.deck[1]).toBe(a);
  });

  test('同一ゾーン内: 移動先 index は取り除いた後の配列への挿入位置（一番上を一番下へ）', () => {
    const b = boardWith(3);
    const [a, x, c] = b[0].piles.deck;
    const r = applyMove(b, mv({ zone: 'deck', index: 0 }, { zone: 'deck', index: 2 }));
    expect(r.ok && r.value[0].piles.deck).toEqual([x, c, a]);
    expect(applyMove(b, mv({ zone: 'deck', index: 0 }, { zone: 'deck', index: 3 })).ok).toBe(false);
  });

  test('stage の空きスロットへ置ける / 埋まったスロットは拒否（元のカードを消滅させない）', () => {
    let b = boardWith(2);
    const r1 = applyMove(b, mv({ zone: 'deck', index: 0 }, { zone: 'stage', index: 2 }));
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    b = r1.value;
    expect(b[0].stage[2]).not.toBeNull();
    const r2 = applyMove(b, mv({ zone: 'deck', index: 0 }, { zone: 'stage', index: 2 }));
    expect(r2).toEqual({ ok: false, error: { kind: 'slot-occupied', ref: { zone: 'stage', index: 2 } } });
  });

  test('climax は 1 枠', () => {
    const b = boardWith(2);
    const r1 = applyMove(b, mv({ zone: 'deck', index: 0 }, { zone: 'climax', index: 0 }));
    expect(r1.ok && r1.value[0].climax).toBeTruthy();
    const r2 = applyMove(b, mv({ zone: 'deck', index: 0 }, { zone: 'climax', index: 1 }));
    expect(r2.ok).toBe(false);
  });

  test.each([
    ['空の移動元', mv({ zone: 'hand', index: 0 }, { zone: 'deck', index: 0 }), 'empty-source'],
    ['範囲外の移動元', mv({ zone: 'deck', index: 5 }, { zone: 'hand', index: 0 }), 'index-out-of-range'],
    ['範囲外の移動先', mv({ zone: 'deck', index: 0 }, { zone: 'hand', index: 3 }), 'index-out-of-range'],
    ['負の index', mv({ zone: 'deck', index: -1 }, { zone: 'hand', index: 0 }), 'index-out-of-range'],
    ['stage の範囲外', mv({ zone: 'deck', index: 0 }, { zone: 'stage', index: 5 }), 'index-out-of-range'],
    ['空の stage スロット', mv({ zone: 'stage', index: 0 }, { zone: 'hand', index: 0 }), 'empty-source'],
  ])('%s はエラー', (_, move, kind) => {
    const r = applyMove(boardWith(2), move);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.kind).toBe(kind);
  });

  test('席ごとに独立している', () => {
    const r = applyMove(boardWith(1), mv({ zone: 'deck', index: 0 }, { zone: 'hand', index: 0 }, 1));
    expect(r).toMatchObject({ ok: false, error: { kind: 'empty-source' } });
  });
});
