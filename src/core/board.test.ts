import { mulberry32 } from './rng';
import { makeCard } from '../testing/fixtures';
import { applyAction as applyGameAction, type Action } from './actions';
import { applyMove, emptyBoard, ENCORE_COST, type Board, type Move } from './board';
import { newGame } from './game';
import { ok } from './result';

/** 盤面だけを見るテスト用に、Game を経由して適用する */
const applyAction = (b: Board, a: Action) => {
  const r = applyGameAction(newGame(b), a, mulberry32(1));
  return r.ok ? ok(r.value.game.players) : r;
};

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

// ---- ヴァイスシュヴァルツのルール: 潰して出す・アンコール・向き・舞台内の移動 ----

/** 手札 n 枚・ストック s 枚の盤面 */
function setup(hand: number, stock: number): Board {
  const b = emptyBoard();
  const piles = {
    ...b[0].piles,
    // 実際のゲームでは山札が 0 枚のまま操作することはない（すぐリフレッシュされる）ので、山札を置いておく
    deck: Array.from({ length: 10 }, () => makeCard()),
    hand: Array.from({ length: hand }, () => makeCard()),
    stock: Array.from({ length: stock }, () => makeCard()),
  };
  return { ...b, 0: { ...b[0], piles } };
}

function run(b: Board, ...actions: Action[]): Board {
  return actions.reduce((acc, a) => {
    const r = applyAction(acc, a);
    if (!r.ok) throw new Error(JSON.stringify(r.error));
    return r.value;
  }, b);
}

const play = (slot: number): Action => ({ type: 'move', move: { seat: 0, from: { zone: 'hand', index: 0 }, to: { zone: 'stage', index: slot } } });
const encore = (instanceId: string): Action => ({ type: 'encore', seat: 0, instanceId });

describe('潰して出す', () => {
  test('埋まった枠に出すと、元のキャラは控え室の一番上へ行き、アンコール候補になる', () => {
    const b0 = setup(2, 0);
    const [first, second] = b0[0].piles.hand;
    const b = run(b0, play(1), play(1));
    expect(b[0].stage[1]).toEqual({ card: second, orientation: 'stand' });
    expect(b[0].piles.waitingRoom[0]).toBe(first);
    expect(b[0].encoreSlots).toEqual({ [first.instanceId]: 1 });
  });

  test('舞台から直接控え室へ置いた場合もアンコール候補になる', () => {
    const b0 = setup(1, 0);
    const card = b0[0].piles.hand[0];
    const b = run(b0, play(3), { type: 'move', move: { seat: 0, from: { zone: 'stage', index: 3 }, to: { zone: 'waitingRoom', index: 0 } } });
    expect(b[0].encoreSlots).toEqual({ [card.instanceId]: 3 });
  });

  test('舞台から控え室以外（手札など）へ戻した場合は候補にならない', () => {
    const b = run(setup(1, 0), play(0), { type: 'move', move: { seat: 0, from: { zone: 'stage', index: 0 }, to: { zone: 'hand', index: 0 } } });
    expect(b[0].encoreSlots).toEqual({});
  });
});

describe('基本のアンコール（ストック 3 枚）', () => {
  test('ストックの上から 3 枚を控え室に払い、もといた枠に【レスト】して戻る', () => {
    const b0 = setup(1, 4);
    const card = b0[0].piles.hand[0];
    const [s0, s1, s2, s3] = b0[0].piles.stock;
    const crushed = run(b0, play(2), { type: 'move', move: { seat: 0, from: { zone: 'stage', index: 2 }, to: { zone: 'waitingRoom', index: 0 } } });
    const b = run(crushed, encore(card.instanceId));
    expect(b[0].stage[2]).toEqual({ card, orientation: 'rest' });
    expect(b[0].piles.stock).toEqual([s3]);
    expect(b[0].piles.waitingRoom).toEqual([s2, s1, s0]); // 最後に払ったカードが一番上
    expect(b[0].encoreSlots).toEqual({});
  });

  test('潰されたキャラをアンコールすると、その枠のキャラは控え室に置かれる（舞台に置くときの共通ルール）', () => {
    const b0 = setup(2, 3);
    const [first, second] = b0[0].piles.hand;
    const b = run(b0, play(0), play(0), encore(first.instanceId));
    expect(b[0].stage[0]).toEqual({ card: first, orientation: 'rest' });
    expect(b[0].piles.waitingRoom[0]).toBe(second);
    expect(b[0].encoreSlots).toEqual({ [second.instanceId]: 0 }); // 押し出されたキャラもアンコールできる
  });

  test('ストック不足は拒否し、盤面を変えない', () => {
    const b0 = setup(2, ENCORE_COST - 1);
    const first = b0[0].piles.hand[0];
    const b = run(b0, play(0), play(0));
    expect(applyAction(b, encore(first.instanceId))).toEqual({
      ok: false,
      error: { kind: 'insufficient-stock', required: 3, actual: 2 },
    });
  });

  test('舞台から来ていないカード・控え室を出たカードはアンコールできない', () => {
    const b0 = setup(2, 3);
    const [first] = b0[0].piles.hand;
    const discarded = run(b0, { type: 'move', move: { seat: 0, from: { zone: 'hand', index: 0 }, to: { zone: 'waitingRoom', index: 0 } } });
    expect(applyAction(discarded, encore(first.instanceId))).toMatchObject({ ok: false, error: { kind: 'not-encorable' } });

    const crushed = run(b0, play(0), play(0));
    const recovered = run(crushed, { type: 'move', move: { seat: 0, from: { zone: 'waitingRoom', index: 0 }, to: { zone: 'hand', index: 0 } } });
    expect(recovered[0].encoreSlots).toEqual({});
    expect(applyAction(recovered, encore(first.instanceId))).toMatchObject({ ok: false, error: { kind: 'not-encorable' } });
  });

  test('控え室の中で並べ替えても候補は残る', () => {
    const b0 = setup(3, 0);
    const first = b0[0].piles.hand[0];
    const b = run(b0, play(0), play(0), { type: 'move', move: { seat: 0, from: { zone: 'hand', index: 0 }, to: { zone: 'waitingRoom', index: 0 } } },
      { type: 'move', move: { seat: 0, from: { zone: 'waitingRoom', index: 1 }, to: { zone: 'waitingRoom', index: 0 } } });
    expect(b[0].encoreSlots).toEqual({ [first.instanceId]: 0 });
  });

  test('"__proto__" のような ID でも誤作動しない', () => {
    expect(applyAction(setup(0, 3), encore('__proto__'))).toMatchObject({ ok: false, error: { kind: 'not-encorable' } });
  });
});

describe('舞台内の移動と向き', () => {
  test('埋まった枠への移動は入れ替え（向きはそれぞれ保つ）', () => {
    const b0 = setup(2, 0);
    const [a, c] = b0[0].piles.hand;
    const b = run(b0, play(0), play(3), { type: 'orient', seat: 0, slot: 3, orientation: 'rest' },
      { type: 'move', move: { seat: 0, from: { zone: 'stage', index: 0 }, to: { zone: 'stage', index: 3 } } });
    expect(b[0].stage[0]).toEqual({ card: c, orientation: 'rest' });
    expect(b[0].stage[3]).toEqual({ card: a, orientation: 'stand' });
    expect(b[0].piles.waitingRoom).toEqual([]);
  });

  test('空いた枠への移動', () => {
    const b = run(setup(1, 0), play(0), { type: 'move', move: { seat: 0, from: { zone: 'stage', index: 0 }, to: { zone: 'stage', index: 4 } } });
    expect(b[0].stage[0]).toBeNull();
    expect(b[0].stage[4]?.orientation).toBe('stand');
  });

  test('出したキャラはスタンド。向きは変更でき、空の枠は拒否', () => {
    const b = run(setup(1, 0), play(1), { type: 'orient', seat: 0, slot: 1, orientation: 'reverse' });
    expect(b[0].stage[1]?.orientation).toBe('reverse');
    expect(applyAction(b, { type: 'orient', seat: 0, slot: 0, orientation: 'rest' })).toMatchObject({ ok: false, error: { kind: 'empty-source' } });
  });

  test('クライマックス置場は上書きしない', () => {
    const b = run(setup(2, 0), { type: 'move', move: { seat: 0, from: { zone: 'hand', index: 0 }, to: { zone: 'climax', index: 0 } } });
    expect(applyAction(b, { type: 'move', move: { seat: 0, from: { zone: 'hand', index: 0 }, to: { zone: 'climax', index: 0 } } }))
      .toMatchObject({ ok: false, error: { kind: 'slot-occupied' } });
  });
});
