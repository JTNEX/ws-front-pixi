import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { LocalGameGateway } from '../adapters/local/LocalGameGateway';
import { LocalRoomApi } from '../adapters/local/LocalRoomApi';
import { emptyBoard, emptyPlayerBoard, type PlayerBoard } from '../core/board';
import { newGame } from '../core/game';
import type { RoomApi } from '../core/ports';
import { viewFor, type GameView, type PlayerView } from '../core/view';
import { makeCard } from '../testing/fixtures';
import { App } from './App';
import { MoveControls } from './components/MoveControls';
import { parseCount, ProcedureControls } from './components/ProcedureControls';
import { RoomTable } from './components/RoomTable';
import { StageControls } from './components/StageControls';
import { useGame } from './hooks/useGame';
import { parseSeat } from './pages/GamePage';
import { ServicesProvider, type Services } from './services';

// Pixi は jsdom で描画できないので、描画層だけを差し替える（ロジックは描画に依存していない）
jest.mock('./board/BoardStage', () => ({
  BoardStage: ({ board }: { board: { 0: { piles: { hand: { count: number } } } } }) => <div data-testid="board">hand:{board[0].piles.hand.count}</div>,
}));

const user = { userId: 'u1', userName: 'テスト太郎' };

function makeServices(overrides: Partial<Services> = {}): Services {
  return { gameGateway: new LocalGameGateway(), roomApi: new LocalRoomApi(user, ['r1']), ...overrides };
}

function renderApp(path: string, services = makeServices()) {
  return render(
    <ServicesProvider services={services}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </ServicesProvider>,
  );
}

describe('LoginPage', () => {
  test('ローカル構成ではログイン不要のリンク', () => {
    renderApp('/');
    expect(screen.getByText(/ローカルで遊ぶ/)).toBeInTheDocument();
  });

  test('リモート構成では Login リンク', () => {
    const roomApi: RoomApi = { ...new LocalRoomApi(), loginUrl: () => 'https://api.example/auth/login' } as RoomApi;
    renderApp('/', makeServices({ roomApi }));
    expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute('href', 'https://api.example/auth/login');
  });
});

describe('RoomTable', () => {
  test('空席に参加ボタン、onEnter に部屋と席を渡す', async () => {
    const onEnter = jest.fn().mockResolvedValue(undefined);
    render(<RoomTable rooms={[{ roomId: 'r1', players: { 0: 'A', 1: null }, observers: 2 }]} onEnter={onEnter} />);
    expect(screen.getByText('A')).toBeInTheDocument();
    fireEvent.click(screen.getByText('参加する'));
    await waitFor(() => expect(onEnter).toHaveBeenCalledWith('r1', 1));
    expect(screen.getByRole('button', { name: '観戦する' })).toBeDisabled(); // 処理中の二重送信防止
    await waitFor(() => expect(screen.getByRole('button', { name: '観戦する' })).toBeEnabled());
    fireEvent.click(screen.getByText('観戦する'));
    await waitFor(() => expect(onEnter).toHaveBeenCalledWith('r1', 'observer'));
    await waitFor(() => expect(screen.getByRole('button', { name: '観戦する' })).toBeEnabled());
  });
});

test('MoveControls は入力から Move を組み立てる', () => {
  const onMove = jest.fn();
  render(<MoveControls seat={1} onMove={onMove} />);
  fireEvent.change(screen.getByLabelText('移動先ゾーン'), { target: { value: 'stage' } });
  fireEvent.change(screen.getByLabelText('移動先位置'), { target: { value: '3' } });
  fireEvent.click(screen.getByText('移動'));
  expect(onMove).toHaveBeenCalledWith({ seat: 1, from: { zone: 'deck', index: 0 }, to: { zone: 'stage', index: 3 } });
});

describe('useGame（Local gateway 経由）', () => {
  test('snapshot を受け、move で盤面が更新される', async () => {
    const services = makeServices();
    const wrapper = ({ children }: { children: ReactNode }) => <ServicesProvider services={services}>{children}</ServicesProvider>;
    const { result, unmount } = renderHook(() => useGame('r1', user, 0), { wrapper });
    await waitFor(() => expect(result.current.state.status).toBe('open'));
    expect(result.current.state.game?.players[0].piles.deck.count).toBe(50);

    act(() => result.current.perform({ type: 'move', move: { seat: 0, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } } }));
    await waitFor(() => expect(result.current.state.game?.players[0].piles.hand.count).toBe(1));

    act(() => result.current.perform({ type: 'move', move: { seat: 0, from: { zone: 'hand', index: 5 }, to: { zone: 'deck', index: 0 } } }));
    await waitFor(() => expect(result.current.state.log.at(-1)).toMatch(/範囲外/));
    unmount();
  });
});

test('ルーム → 参加 → ゲーム画面で移動できる（結合）', async () => {
  renderApp('/room');
  fireEvent.click((await screen.findAllByText('参加する'))[0]);
  expect(await screen.findByText(/部屋 r1 \/ P0/)).toBeInTheDocument();
  expect(await screen.findByTestId('board')).toHaveTextContent('hand:0');
  fireEvent.click(screen.getByText('移動'));
  await waitFor(() => expect(screen.getByTestId('board')).toHaveTextContent('hand:1'));
});

test.each([
  ['0', 0],
  ['1', 1],
  ['', null],
  [null, null],
  ['2', null],
  ['01', null],
  ['observer', null],
])('parseSeat(%p) = %p', (raw, expected) => {
  expect(parseSeat(raw as string | null)).toBe(expected);
});

describe('StageControls', () => {
  const crushed = makeCard({ name: '潰されたキャラ' });
  const onStage = makeCard({ name: '舞台のキャラ' });
  const board = (stock: number): PlayerView => {
    const b = emptyPlayerBoard();
    const pb: PlayerBoard = {
      ...b,
      stage: [{ card: onStage, orientation: 'stand' }, null, null, null, null],
      piles: { ...b.piles, waitingRoom: [crushed], stock: Array.from({ length: stock }, () => makeCard()) },
      encoreSlots: { [crushed.instanceId]: 0 },
    };
    return viewFor(newGame({ ...emptyBoard(), 0: pb }), 0).players[0];
  };

  test('アンコール候補を表示し、押すと encore を送る', () => {
    const onAction = jest.fn();
    render(<StageControls seat={0} board={board(3)} onAction={onAction} />);
    fireEvent.click(screen.getByRole('button', { name: /潰されたキャラ を stage\[0\] へアンコール/ }));
    expect(onAction).toHaveBeenCalledWith({ type: 'encore', seat: 0, instanceId: crushed.instanceId });
  });

  test('ストックが 3 枚未満ならアンコールできない', () => {
    render(<StageControls seat={0} board={board(2)} onAction={jest.fn()} />);
    expect(screen.getByRole('button', { name: /アンコール/ })).toBeDisabled();
  });

  test('向きを変えると orient を送る', () => {
    const onAction = jest.fn();
    render(<StageControls seat={0} board={board(0)} onAction={onAction} />);
    fireEvent.change(screen.getByLabelText('stage[0] の向き'), { target: { value: 'rest' } });
    expect(onAction).toHaveBeenCalledWith({ type: 'orient', seat: 0, slot: 0, orientation: 'rest' });
  });
});

describe('ProcedureControls', () => {
  const game = (active: 0 | 1, clock = 0): GameView => {
    const g = newGame(emptyBoard());
    const pb = g.players[0];
    return viewFor({
      players: { ...g.players, 0: { ...pb, piles: { ...pb.piles, hand: [makeCard({ name: '手札A' })], clock: Array.from({ length: clock }, (_, i) => makeCard({ name: `クロック${i}` })) } } },
      turn: { number: 3, active, phase: 'main' },
      mulliganDone: { 0: true, 1: true },
    }, 0);
  };

  test('フェイズを表示し、ダメージは指定した量で自分の席に送る', () => {
    const onAction = jest.fn();
    render(<ProcedureControls seat={0} game={game(0)} onAction={onAction} />);
    expect(screen.getByText(/ターン 3 \/ P0 のターン \/ メインフェイズ/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('受けるダメージ'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'ダメージを受ける' }));
    expect(onAction).toHaveBeenCalledWith({ type: 'damage', seat: 0, amount: 3 });
    fireEvent.click(screen.getByRole('button', { name: 'クロック' }));
    expect(onAction).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'clockFromHand', seat: 0 }));
  });

  test('相手のターンでは「次のフェイズへ」を押せない', () => {
    render(<ProcedureControls seat={0} game={game(1)} onAction={jest.fn()} />);
    expect(screen.getByRole('button', { name: '次のフェイズへ' })).toBeDisabled();
  });

  test('クロック 7 枚以上でレベルアップ待ちを表示し、古い 7 枚を候補にする', () => {
    const onAction = jest.fn();
    render(<ProcedureControls seat={0} game={game(0, 8)} onAction={onAction} />);
    expect(screen.getByRole('alert')).toHaveTextContent('レベルアップ待ち');
    expect(screen.queryByRole('button', { name: 'クロック0' })).toBeNull(); // 最新のカードは候補外
    fireEvent.click(screen.getByRole('button', { name: 'クロック7' }));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ type: 'levelUp', seat: 0 }));
  });
});

describe('parseCount', () => {
  test.each([
    ['1', 1],
    ['50', 50],
    [' 3 ', 3],
    ['', null],
    ['0', null],
    ['51', null],
    ['1.5', null],
    ['-2', null],
    ['abc', null],
  ])('%p → %p', (raw, expected) => {
    expect(parseCount(raw)).toBe(expected);
  });
});
