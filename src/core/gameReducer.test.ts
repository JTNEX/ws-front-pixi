import { makeCard } from '../testing/fixtures';
import { emptyBoard } from './board';
import { newGame } from './game';
import { gameReducer, initialGameState, type GameState } from './gameReducer';
import { viewFor } from './view';

const deckBoard = () => {
  const b = emptyBoard();
  return { ...b, 0: { ...b[0], piles: { ...b[0].piles, deck: [makeCard(), makeCard()] } } };
};
const view = viewFor(newGame(deckBoard()), 0);

const withBoard = (): GameState => gameReducer(initialGameState, { type: 'server', message: { type: 'snapshot', game: view } });

test('snapshot で盤面（自分の席のビュー）を置き換える', () => {
  const s = withBoard();
  expect(s.game?.players[0].piles.deck).toEqual({ count: 2, cards: null });
});

test('update で盤面を置き換え、サーバのログを追加する', () => {
  const next = { ...view, turn: { ...view.turn, number: 2 } };
  const s = gameReducer(withBoard(), { type: 'server', message: { type: 'update', game: next, log: ['P0: 1 枚ドロー', '補足'] } });
  expect(s.game).toBe(next);
  expect(s.log.slice(-2)).toEqual(['P0: 1 枚ドロー', '補足']);
});

test('error は盤面を変えずにログに残す', () => {
  const before = withBoard();
  const after = gameReducer(before, { type: 'server', message: { type: 'error', message: 'だめ' } });
  expect(after.game).toBe(before.game);
  expect(after.log.at(-1)).toBe('サーバ: だめ');
});

test('接続し直すとき（connecting）は前の席のビューを捨てる', () => {
  const opened = gameReducer(withBoard(), { type: 'status', status: 'open' });
  expect(opened.game).not.toBeNull();
  expect(gameReducer(opened, { type: 'status', status: 'connecting' }).game).toBeNull();
});

test('同じ status なら同一参照を返す', () => {
  expect(gameReducer(initialGameState, { type: 'status', status: 'connecting' })).toBe(initialGameState);
});
