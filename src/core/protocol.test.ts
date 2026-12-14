import { makeCard } from '../testing/fixtures';
import type { Action, ActionType } from './actions';
import { emptyBoard, type Board } from './board';
import { newGame } from './game';
import { parseClientMessage, parseServerMessage, serializeClientMessage } from './protocol';
import { viewFor } from './view';

/** 土台: P0 から見た、空の盤面のビュー（JSON 経由で素のオブジェクトにして、壊して使う） */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const base = (b: Board = emptyBoard()): any => JSON.parse(JSON.stringify(viewFor(newGame(b), 0)));
const snapshot = (game: unknown) => JSON.stringify({ type: 'snapshot', game });
const broken = (f: (v: ReturnType<typeof base>) => void) => {
  const v = base();
  f(v);
  return snapshot(v);
};

describe('parseServerMessage', () => {
  test('snapshot を検証して受理する', () => {
    const b = emptyBoard();
    const withCards = { ...b, 0: { ...b[0], piles: { ...b[0].piles, deck: [makeCard()], hand: [makeCard()] } } };
    expect(parseServerMessage(snapshot(base(withCards))).ok).toBe(true);
  });

  test('対照: 拒否ケースの土台そのものは受理される', () => {
    expect(parseServerMessage(snapshot(base())).ok).toBe(true);
  });

  test.each([1, 'observer'] as const)('視点 %p のビューも受理する', (viewer) => {
    const b = emptyBoard();
    const withCards = { ...b, 0: { ...b[0], piles: { ...b[0].piles, deck: [makeCard()], hand: [makeCard()] } } };
    expect(parseServerMessage(snapshot(JSON.parse(JSON.stringify(viewFor(newGame(withCards), viewer))))).ok).toBe(true);
  });

  test('update は盤面とログを受理する', () => {
    const r = parseServerMessage(JSON.stringify({ type: 'update', game: base(), log: ['a', 'b'] }));
    expect(r.ok && r.value.type === 'update' && r.value.log).toEqual(['a', 'b']);
  });

  test.each([
    ['壊れた JSON', '{'],
    ['未知の種別', JSON.stringify({ type: 'init' })],
    ['配列', '[]'],
    ['旧形式の applied（クライアントでの再生は廃止）', JSON.stringify({ type: 'applied', action: { type: 'shuffleDeck', seat: 0 }, seed: 1 })],
    ['ビューでない旧形式の snapshot（全情報の Game）', snapshot(JSON.parse(JSON.stringify(newGame(emptyBoard()))))],
    ['ログが文字列の配列でない update', JSON.stringify({ type: 'update', game: base(), log: [1] })],
    ['ログがない update', JSON.stringify({ type: 'update', game: base() })],
    ['viewer が不正', broken((v) => (v.viewer = 2))],
    ['山札の中身が送られている', broken((v) => (v.players[0].piles.deck = { count: 1, cards: [makeCard()] }))],
    ['相手の手札の中身が送られている', broken((v) => (v.players[1].piles.hand = { count: 1, cards: [makeCard()] }))],
    ['公開ゾーンが裏向き', broken((v) => (v.players[0].piles.clock = { count: 0, cards: null }))],
    ['観戦者に手札の中身', broken((v) => { v.viewer = 'observer'; })],
    ['枚数と中身が食い違う', broken((v) => (v.players[0].piles.hand = { count: 2, cards: [makeCard()] }))],
    ['負の枚数', broken((v) => (v.players[0].piles.deck = { count: -1, cards: null }))],
    ['stage の長さ違い', broken((v) => (v.players[0].stage = []))],
    ['不正なフェイズ', broken((v) => (v.turn.phase = 'lunch'))],
    ['舞台にカードを直置き（向きがない）', broken((v) => (v.players[0].stage[0] = makeCard()))],
    ['encoreSlots の枠が範囲外', broken((v) => (v.players[0].encoreSlots = { x: 7 }))],
    ['項目が欠けたカード', broken((v) => (v.players[0].piles.hand = { count: 1, cards: [{ instanceId: 'x', name: 'n' }] }))],
    ['mulliganDone がない', broken((v) => delete v.mulliganDone)],
    ['mulliganDone が真偽値でない', broken((v) => (v.mulliganDone[0] = 'yes'))],
    ['控え室にない encoreSlots', broken((v) => (v.players[0].encoreSlots = { ghost: 0 }))],
    ['山札 0 で控え室が残る（リフレッシュ漏れ）', broken((v) => (v.players[0].piles.waitingRoom = { count: 1, cards: [makeCard()] }))],
    ['instanceId の重複', broken((v) => { const c = makeCard(); v.players[0].piles.deck = { count: 1, cards: null }; v.players[0].piles.waitingRoom = { count: 1, cards: [c] }; v.players[1].piles.waitingRoom = { count: 1, cards: [c] }; v.players[1].piles.deck = { count: 1, cards: null }; })],
  ])('%s は拒否', (_, raw) => {
    expect(parseServerMessage(raw).ok).toBe(false);
  });
});

describe('parseClientMessage（権威側の入力検証）', () => {
  const action = (a: unknown) => JSON.stringify({ type: 'action', roomId: 'r', action: a });

  test('すべての Action 種別が往復できる（種別を足してサンプルを忘れると型エラー）', () => {
    const samples: Record<ActionType, Action> = {
      move: { type: 'move', move: { seat: 0, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } } },
      encore: { type: 'encore', seat: 0, instanceId: 'c1' },
      orient: { type: 'orient', seat: 1, slot: 4, orientation: 'reverse' },
      draw: { type: 'draw', seat: 0, count: 2 },
      shuffleDeck: { type: 'shuffleDeck', seat: 1 },
      mulligan: { type: 'mulligan', seat: 0, instanceIds: ['a', 'b'] },
      clockFromHand: { type: 'clockFromHand', seat: 1, instanceId: 'x' },
      payStock: { type: 'payStock', seat: 0, count: 3 },
      triggerCheck: { type: 'triggerCheck', seat: 0 },
      damage: { type: 'damage', seat: 1, amount: 4 },
      levelUp: { type: 'levelUp', seat: 0, instanceId: 'y' },
      nextPhase: { type: 'nextPhase', seat: 1 },
    };
    for (const a of Object.values(samples)) {
      expect(parseClientMessage(serializeClientMessage({ type: 'action', roomId: 'r', action: a }))).toEqual({ ok: true, value: { type: 'action', roomId: 'r', action: a } });
    }
  });

  test('join と leave を受理する', () => {
    expect(parseClientMessage(serializeClientMessage({ type: 'join', roomId: 'r', userId: 'u', seat: 1 })).ok).toBe(true);
    expect(parseClientMessage(serializeClientMessage({ type: 'leave', roomId: 'r', userId: 'u' })).ok).toBe(true);
  });

  test.each([
    ['不正なゾーン', action({ type: 'move', move: { seat: 0, from: { zone: 'public', index: 0 }, to: { zone: 'hand', index: 0 } } })],
    ['不正な席', action({ type: 'move', move: { seat: 2, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } } })],
    ['未知の Action 種別', action({ type: 'toString', seat: 0 })],
    ['不正な向き', action({ type: 'orient', seat: 0, slot: 0, orientation: 'sideways' })],
    ['__proto__ ゾーン', action({ type: 'move', move: { seat: 0, from: { zone: '__proto__', index: 0 }, to: { zone: 'hand', index: 0 } } })],
    ['小数の index', action({ type: 'move', move: { seat: 0, from: { zone: 'deck', index: 0.5 }, to: { zone: 'hand', index: 0 } } })],
    ['roomId がない', JSON.stringify({ type: 'action', action: { type: 'shuffleDeck', seat: 0 } })],
    ['不正な join の席', JSON.stringify({ type: 'join', roomId: 'r', userId: 'u', seat: 3 })],
  ])('%s は拒否', (_, raw) => {
    expect(parseClientMessage(raw).ok).toBe(false);
  });
});

test('serializeClientMessage は JSON を正しくエスケープする（文字列連結をやめた理由）', () => {
  const raw = serializeClientMessage({ type: 'join', roomId: 'a"b', userId: 'u', seat: 'observer' });
  expect(JSON.parse(raw)).toEqual({ type: 'join', roomId: 'a"b', userId: 'u', seat: 'observer' });
});
