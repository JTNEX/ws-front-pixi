import { makeCard } from '../testing/fixtures';
import type { Action, ActionType } from './actions';
import { emptyBoard } from './board';
import { newGame } from './game';
import { parseServerMessage, serializeClientMessage } from './protocol';

const TURN = { number: 1, active: 0, phase: 'main' };
const DONE = { 0: true, 1: true };

describe('parseServerMessage', () => {
  test('snapshot を検証して受理する', () => {
    const board = emptyBoard();
    const withCard = { ...board, 0: { ...board[0], piles: { ...board[0].piles, deck: [makeCard()] } } };
    const r = parseServerMessage(JSON.stringify({ type: 'snapshot', game: newGame(withCard) }));
    expect(r.ok).toBe(true);
  });

  test.each([
    ['move', { type: 'move', move: { seat: 1, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } } }],
    ['encore', { type: 'encore', seat: 0, instanceId: 'c1' }],
    ['orient', { type: 'orient', seat: 0, slot: 2, orientation: 'rest' }],
  ])('applied(%s) を受理する', (_, action) => {
    expect(parseServerMessage(JSON.stringify({ type: 'applied', action, seed: 5 }))).toEqual({ ok: true, value: { type: 'applied', action, seed: 5 } });
  });

  test('対照: 上の拒否ケースの土台（空の盤面 + TURN）自体は受理される', () => {
    expect(parseServerMessage(JSON.stringify({ type: 'snapshot', game: { players: emptyBoard(), turn: TURN, mulliganDone: DONE } })).ok).toBe(true);
  });

  test('すべての Action 種別が往復できる（種別を足してサンプルを忘れると型エラー）', () => {
    const samples: Record<ActionType, Action> = {
      move: { type: 'move', move: { seat: 0, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } } },
      encore: { type: 'encore', seat: 0, instanceId: 'c1' },
      orient: { type: 'orient', seat: 1, slot: 4, orientation: 'reverse' },
      draw: { type: 'draw', seat: 0, count: 2 },
      shuffleDeck: { type: 'shuffleDeck', seat: 1 },
      mulligan: { type: 'mulligan', seat: 0, instanceIds: ['a', 'b'] },
      clockFromHand: { type: 'clockFromHand', seat: 0, instanceId: 'x' },
      payStock: { type: 'payStock', seat: 1, count: 3 },
      triggerCheck: { type: 'triggerCheck', seat: 0 },
      damage: { type: 'damage', seat: 1, amount: 4 },
      levelUp: { type: 'levelUp', seat: 0, instanceId: 'y' },
      nextPhase: { type: 'nextPhase', seat: 1 },
    };
    for (const action of Object.values(samples)) {
      expect(parseServerMessage(JSON.stringify({ type: 'applied', action, seed: 0 }))).toEqual({ ok: true, value: { type: 'applied', action, seed: 0 } });
    }
  });

  test.each([
    ['壊れた JSON', '{'],
    ['未知の種別', JSON.stringify({ type: 'init' })],
    ['不正なゾーン', JSON.stringify({ type: 'applied', action: { type: 'move', move: { seat: 0, from: { zone: 'public', index: 0 }, to: { zone: 'hand', index: 0 } } } })],
    ['不正な席', JSON.stringify({ type: 'applied', action: { type: 'move', move: { seat: 2, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } } } })],
    ['stage の長さ違い', JSON.stringify({ type: 'snapshot', game: { players: { ...emptyBoard(), 0: { ...emptyBoard()[0], stage: [] } }, turn: TURN, mulliganDone: DONE } })],
    ['配列', '[]'],
    ['seed なしの applied', JSON.stringify({ type: 'applied', action: { type: 'shuffleDeck', seat: 0 } })],
    ['範囲外の seed', JSON.stringify({ type: 'applied', action: { type: 'shuffleDeck', seat: 0 }, seed: -1 })],
    ['未知の Action 種別', JSON.stringify({ type: 'applied', action: { type: 'toString', seat: 0 }, seed: 0 })],
    ['不正なフェイズ', JSON.stringify({ type: 'snapshot', game: { players: emptyBoard(), turn: { number: 1, active: 0, phase: 'lunch' } } })],
    ['旧形式の snapshot（board）', JSON.stringify({ type: 'snapshot', board: emptyBoard() })],
    ['旧形式の moved', JSON.stringify({ type: 'moved', move: { seat: 0, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } } })],
    ['不正な向き', JSON.stringify({ type: 'applied', action: { type: 'orient', seat: 0, slot: 0, orientation: 'sideways' } })],
    ['舞台にカードを直置き（向きがない）', JSON.stringify({ type: 'snapshot', game: { players: { ...emptyBoard(), 0: { ...emptyBoard()[0], stage: [makeCard(), null, null, null, null] } }, turn: TURN, mulliganDone: DONE } })],
    ['encoreSlots の枠が範囲外', JSON.stringify({ type: 'snapshot', game: { players: { ...emptyBoard(), 0: { ...emptyBoard()[0], encoreSlots: { x: 7 } } }, turn: TURN, mulliganDone: DONE } })],
    ['項目が欠けたカード', JSON.stringify({ type: 'snapshot', game: { players: { ...emptyBoard(), 0: { ...emptyBoard()[0], piles: { ...emptyBoard()[0].piles, deck: [{ instanceId: 'x', cardNo: 'a', name: 'n', imageURL: '', features: [] }] } } }, turn: TURN, mulliganDone: DONE } })],
    ['mulliganDone がない', JSON.stringify({ type: 'snapshot', game: { players: emptyBoard(), turn: TURN } })],
    ['mulliganDone が真偽値でない', JSON.stringify({ type: 'snapshot', game: { players: emptyBoard(), turn: TURN, mulliganDone: { 0: 'yes', 1: true } } })],
    ['控え室にない encoreSlots', JSON.stringify({ type: 'snapshot', game: { players: { ...emptyBoard(), 0: { ...emptyBoard()[0], encoreSlots: { ghost: 0 } } }, turn: TURN, mulliganDone: DONE } })],
    ['山札 0 で控え室が残る（リフレッシュ漏れ）', JSON.stringify({ type: 'snapshot', game: { players: { ...emptyBoard(), 0: { ...emptyBoard()[0], piles: { ...emptyBoard()[0].piles, waitingRoom: [makeCard()] } } }, turn: TURN, mulliganDone: DONE } })],
    ['instanceId の重複', (() => { const c = makeCard(); const b = emptyBoard(); return JSON.stringify({ type: 'snapshot', game: { players: { ...b, 0: { ...b[0], piles: { ...b[0].piles, deck: [c] } }, 1: { ...b[1], piles: { ...b[1].piles, hand: [c] } } }, turn: TURN, mulliganDone: DONE } }); })()],
    ['__proto__ ゾーン', JSON.stringify({ type: 'applied', action: { type: 'move', move: { seat: 0, from: { zone: '__proto__', index: 0 }, to: { zone: 'hand', index: 0 } } } })],
    ['小数の index', JSON.stringify({ type: 'applied', action: { type: 'move', move: { seat: 0, from: { zone: 'deck', index: 0.5 }, to: { zone: 'hand', index: 0 } } } })],
  ])('%s は拒否', (_, raw) => {
    expect(parseServerMessage(raw).ok).toBe(false);
  });
});

test('serializeClientMessage は JSON を正しくエスケープする（文字列連結をやめた理由）', () => {
  const raw = serializeClientMessage({ type: 'join', roomId: 'a"b', userId: 'u', seat: 'observer' });
  expect(JSON.parse(raw)).toEqual({ type: 'join', roomId: 'a"b', userId: 'u', seat: 'observer' });
});
