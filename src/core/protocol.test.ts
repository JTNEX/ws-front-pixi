import { makeCard } from '../testing/fixtures';
import { emptyBoard } from './board';
import { parseServerMessage, serializeClientMessage } from './protocol';

describe('parseServerMessage', () => {
  test('snapshot を検証して受理する', () => {
    const board = emptyBoard();
    const withCard = { ...board, 0: { ...board[0], piles: { ...board[0].piles, deck: [makeCard()] } } };
    const r = parseServerMessage(JSON.stringify({ type: 'snapshot', board: withCard }));
    expect(r.ok).toBe(true);
  });

  test.each([
    ['move', { type: 'move', move: { seat: 1, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } } }],
    ['encore', { type: 'encore', seat: 0, instanceId: 'c1' }],
    ['orient', { type: 'orient', seat: 0, slot: 2, orientation: 'rest' }],
  ])('applied(%s) を受理する', (_, action) => {
    expect(parseServerMessage(JSON.stringify({ type: 'applied', action }))).toEqual({ ok: true, value: { type: 'applied', action } });
  });

  test.each([
    ['壊れた JSON', '{'],
    ['未知の種別', JSON.stringify({ type: 'init' })],
    ['不正なゾーン', JSON.stringify({ type: 'applied', action: { type: 'move', move: { seat: 0, from: { zone: 'public', index: 0 }, to: { zone: 'hand', index: 0 } } } })],
    ['不正な席', JSON.stringify({ type: 'applied', action: { type: 'move', move: { seat: 2, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } } } })],
    ['stage の長さ違い', JSON.stringify({ type: 'snapshot', board: { ...emptyBoard(), 0: { ...emptyBoard()[0], stage: [] } } })],
    ['配列', '[]'],
    ['旧形式の moved', JSON.stringify({ type: 'moved', move: { seat: 0, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } } })],
    ['不正な向き', JSON.stringify({ type: 'applied', action: { type: 'orient', seat: 0, slot: 0, orientation: 'sideways' } })],
    ['舞台にカードを直置き（向きがない）', JSON.stringify({ type: 'snapshot', board: { ...emptyBoard(), 0: { ...emptyBoard()[0], stage: [makeCard(), null, null, null, null] } } })],
    ['encoreSlots の枠が範囲外', JSON.stringify({ type: 'snapshot', board: { ...emptyBoard(), 0: { ...emptyBoard()[0], encoreSlots: { x: 7 } } } })],
    ['項目が欠けたカード', JSON.stringify({ type: 'snapshot', board: { ...emptyBoard(), 0: { ...emptyBoard()[0], piles: { ...emptyBoard()[0].piles, deck: [{ instanceId: 'x', cardNo: 'a', name: 'n', imageURL: '', features: [] }] } } } })],
    ['instanceId の重複', (() => { const c = makeCard(); const b = emptyBoard(); return JSON.stringify({ type: 'snapshot', board: { ...b, 0: { ...b[0], piles: { ...b[0].piles, deck: [c] } }, 1: { ...b[1], piles: { ...b[1].piles, hand: [c] } } } }); })()],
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
