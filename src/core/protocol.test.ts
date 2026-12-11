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

  test('moved を受理する', () => {
    const move = { seat: 1, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } };
    expect(parseServerMessage(JSON.stringify({ type: 'moved', move }))).toEqual({ ok: true, value: { type: 'moved', move } });
  });

  test.each([
    ['壊れた JSON', '{'],
    ['未知の種別', JSON.stringify({ type: 'init' })],
    ['不正なゾーン', JSON.stringify({ type: 'moved', move: { seat: 0, from: { zone: 'public', index: 0 }, to: { zone: 'hand', index: 0 } } })],
    ['不正な席', JSON.stringify({ type: 'moved', move: { seat: 2, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } } })],
    ['stage の長さ違い', JSON.stringify({ type: 'snapshot', board: { ...emptyBoard(), 0: { ...emptyBoard()[0], stage: [] } } })],
    ['配列', '[]'],
    ['項目が欠けたカード', JSON.stringify({ type: 'snapshot', board: { ...emptyBoard(), 0: { ...emptyBoard()[0], piles: { ...emptyBoard()[0].piles, deck: [{ instanceId: 'x', cardNo: 'a', name: 'n', imageURL: '', features: [] }] } } } })],
    ['instanceId の重複', (() => { const c = makeCard(); const b = emptyBoard(); return JSON.stringify({ type: 'snapshot', board: { ...b, 0: { ...b[0], piles: { ...b[0].piles, deck: [c] } }, 1: { ...b[1], piles: { ...b[1].piles, hand: [c] } } } }); })()],
    ['__proto__ ゾーン', JSON.stringify({ type: 'moved', move: { seat: 0, from: { zone: '__proto__', index: 0 }, to: { zone: 'hand', index: 0 } } })],
    ['小数の index', JSON.stringify({ type: 'moved', move: { seat: 0, from: { zone: 'deck', index: 0.5 }, to: { zone: 'hand', index: 0 } } })],
  ])('%s は拒否', (_, raw) => {
    expect(parseServerMessage(raw).ok).toBe(false);
  });
});

test('serializeClientMessage は JSON を正しくエスケープする（文字列連結をやめた理由）', () => {
  const raw = serializeClientMessage({ type: 'join', roomId: 'a"b', userId: 'u', seat: 'observer' });
  expect(JSON.parse(raw)).toEqual({ type: 'join', roomId: 'a"b', userId: 'u', seat: 'observer' });
});
