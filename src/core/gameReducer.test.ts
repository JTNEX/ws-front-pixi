import { makeCard } from '../testing/fixtures';
import { emptyBoard, type Move } from './board';
import { newGame } from './game';
import { gameReducer, initialGameState, type GameState } from './gameReducer';

const deckBoard = () => {
  const b = emptyBoard();
  return { ...b, 0: { ...b[0], piles: { ...b[0].piles, deck: [makeCard(), makeCard()] } } };
};
const draw: Move = { seat: 0, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } };

const withBoard = (): GameState => gameReducer(initialGameState, { type: 'server', message: { type: 'snapshot', game: newGame(deckBoard()) } });

test('snapshot で盤面を置き換える', () => {
  const s = withBoard();
  expect(s.game?.players[0].piles.deck).toHaveLength(2);
});

test('applied を applyAction で適用する', () => {
  const s = gameReducer(withBoard(), { type: 'server', message: { type: 'applied', action: { type: 'move', move: draw }, seed: 1 } });
  expect(s.game?.players[0].piles.hand).toHaveLength(1);
  expect(s.log.at(-1)).toContain('deck[0] → hand[0]');
});

test('不正な move では game の参照が変わらず、ログに残る', () => {
  const before = withBoard();
  const bad: Move = { seat: 0, from: { zone: 'hand', index: 0 }, to: { zone: 'deck', index: 0 } };
  const after = gameReducer(before, { type: 'server', message: { type: 'applied', action: { type: 'move', move: bad }, seed: 1 } });
  expect(after.game).toBe(before.game);
  expect(after.log.at(-1)).toContain('適用できません');
});

test('盤面受信前の applied は無視してログに残す', () => {
  const s = gameReducer(initialGameState, { type: 'server', message: { type: 'applied', action: { type: 'move', move: draw }, seed: 1 } });
  expect(s.game).toBeNull();
  expect(s.log).toHaveLength(1);
});

test('同じ status なら同一参照を返す', () => {
  expect(gameReducer(initialGameState, { type: 'status', status: 'connecting' })).toBe(initialGameState);
});

test('詳細を出す操作（ダメージなど）は説明の行を重複させない', () => {
  const s = gameReducer(withBoard(), { type: 'server', message: { type: 'applied', action: { type: 'damage', seat: 0, amount: 1 }, seed: 1 } });
  const added = s.log.slice(withBoard().log.length);
  expect(added).toHaveLength(1);
  expect(added[0]).toMatch(/^P0: ダメージ 1 → /);
});
