import type { Action } from '../core/actions';
import { emptyBoard, type Move } from '../core/board';
import { newGame } from '../core/game';
import type { GameListener } from '../core/ports';
import type { ServerMessage } from '../core/protocol';
import { makeCard } from '../testing/fixtures';
import { readConfig } from './config';
import { LocalGameGateway } from './local/LocalGameGateway';
import { LocalRoomApi } from './local/LocalRoomApi';
import { WebSocketGameGateway, type SocketLike } from './ws/WebSocketGameGateway';

const user = { userId: 'u1', userName: 'ユーザー1' };
const draw: Move = { seat: 0, from: { zone: 'deck', index: 0 }, to: { zone: 'hand', index: 0 } };
const drawAction: Action = { type: 'move', move: draw };

function recorder() {
  const messages: ServerMessage[] = [];
  const statuses: string[] = [];
  const notices: string[] = [];
  const listener: GameListener = {
    onMessage: (m) => messages.push(m),
    onStatus: (s) => statuses.push(s),
    onNotice: (t) => notices.push(t),
  };
  return { listener, messages, statuses, notices };
}

describe('readConfig', () => {
  test('未設定・空文字はローカル扱い（null）', () => {
    expect(readConfig({})).toEqual({ apiBaseUrl: null, wsUrl: null });
    expect(readConfig({ REACT_APP_WS_URL: ' ' }).wsUrl).toBeNull();
    expect(readConfig({ REACT_APP_API_BASE_URL: 'https://x' }).apiBaseUrl).toBe('https://x');
  });
});

describe('LocalGameGateway', () => {
  const syncSchedule = (fn: () => void) => fn();
  const game = () => {
    const b = emptyBoard();
    return newGame({ ...b, 0: { ...b[0], piles: { ...b[0].piles, deck: [makeCard()] } } });
  };
  const SEED = 7;

  test('接続すると snapshot、move は全接続へ配信', () => {
    const gw = new LocalGameGateway(game, syncSchedule, () => SEED);
    const a = recorder();
    const b = recorder();
    const sa = gw.connect({ roomId: 'r', user, seat: 0 }, a.listener);
    gw.connect({ roomId: 'r', user, seat: 0 }, b.listener);
    sa.sendAction(drawAction);
    expect(a.statuses).toEqual(['connecting', 'open']);
    expect(a.messages.map((m) => m.type)).toEqual(['snapshot', 'applied']);
    expect(b.messages.map((m) => m.type)).toEqual(['snapshot', 'applied']);
  });

  test('不正な move は送信元にだけ error', () => {
    const gw = new LocalGameGateway(game, syncSchedule, () => SEED);
    const a = recorder();
    const b = recorder();
    const sa = gw.connect({ roomId: 'r', user, seat: 0 }, a.listener);
    gw.connect({ roomId: 'r', user, seat: 0 }, b.listener);
    sa.sendAction(drawAction);
    sa.sendAction(drawAction); // 山札は 1 枚なので 2 回目は失敗
    expect(a.messages.at(-1)?.type).toBe('error');
    expect(b.messages.map((m) => m.type)).toEqual(['snapshot', 'applied']);
  });

  test('close 後は配信されない（遅延配送中に閉じても）', () => {
    const queue: (() => void)[] = [];
    const gw = new LocalGameGateway(game, (fn) => queue.push(fn), () => SEED);
    const a = recorder();
    const s = gw.connect({ roomId: 'r', user, seat: 0 }, a.listener);
    s.close();
    queue.forEach((fn) => fn());
    expect(a.messages).toEqual([]);
    expect(a.statuses).toEqual(['connecting', 'closed']);
  });

  test('接続直後に別の接続が move しても二重適用されない（snapshot は接続時点で確定）', () => {
    const queue: (() => void)[] = [];
    const gw = new LocalGameGateway(game, (fn) => queue.push(fn), () => SEED);
    const a = recorder();
    const late = recorder();
    const sa = gw.connect({ roomId: 'r', user, seat: 0 }, a.listener);
    gw.connect({ roomId: 'r', user, seat: 1 }, late.listener); // snapshot は配送待ち
    sa.sendAction(drawAction); // その間に move
    queue.forEach((fn) => fn());
    const snap = late.messages[0];
    expect(snap.type).toBe('snapshot');
    if (snap.type !== 'snapshot') return;
    expect(snap.game.players[0].piles.deck).toHaveLength(1); // move 前の盤面
    expect(late.messages[1]).toEqual({ type: 'applied', action: drawAction, seed: SEED });
  });

  test('自分の席以外・観戦者の move は拒否', () => {
    const gw = new LocalGameGateway(game, syncSchedule, () => SEED);
    const p1 = recorder();
    const obs = recorder();
    gw.connect({ roomId: 'r', user, seat: 1 }, p1.listener).sendAction(drawAction);
    gw.connect({ roomId: 'r', user, seat: 'observer' }, obs.listener).sendAction(drawAction);
    expect(p1.messages.at(-1)).toMatchObject({ type: 'error' });
    expect(obs.messages.at(-1)).toMatchObject({ type: 'error' });
  });

  test('部屋ごとに盤面が独立', () => {
    const gw = new LocalGameGateway(game, syncSchedule, () => SEED);
    const a = recorder();
    gw.connect({ roomId: 'r1', user, seat: 0 }, recorder().listener).sendAction(drawAction);
    gw.connect({ roomId: 'r2', user, seat: 0 }, a.listener).sendAction(drawAction);
    expect(a.messages.at(-1)?.type).toBe('applied');
  });
});

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: string[] = [];
  closed = false;
  onopen: SocketLike['onopen'] = null;
  onmessage: SocketLike['onmessage'] = null;
  onclose: SocketLike['onclose'] = null;
  onerror: SocketLike['onerror'] = null;
  send(data: string) {
    if (this.readyState !== 1) throw new Error('InvalidStateError');
    this.sent.push(data);
  }
  close() {
    this.closed = true;
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  receive(data: unknown) {
    this.onmessage?.({ data });
  }
}

describe('WebSocketGameGateway', () => {
  function setup() {
    const socket = new FakeSocket();
    const gw = new WebSocketGameGateway('wss://example.test', () => socket);
    const rec = recorder();
    const session = gw.connect({ roomId: 'room"1', user, seat: 0 }, rec.listener);
    return { socket, session, ...rec };
  }

  test('open で join を送り、move を JSON で送る', () => {
    const { socket, session, statuses } = setup();
    socket.open();
    session.sendAction(drawAction);
    expect(statuses).toEqual(['connecting', 'open']);
    expect(socket.sent.map((s) => JSON.parse(s))).toEqual([
      { type: 'join', roomId: 'room"1', userId: 'u1', seat: 0 },
      { type: 'action', roomId: 'room"1', action: drawAction },
    ]);
  });

  test('受信を検証し、不正なものは notice にする', () => {
    const { socket, messages, notices } = setup();
    socket.open();
    socket.receive(JSON.stringify({ type: 'applied', action: drawAction, seed: 3 }));
    socket.receive('{"type":"init"}');
    expect(messages).toEqual([{ type: 'applied', action: drawAction, seed: 3 }]);
    expect(notices[0]).toContain('未知のメッセージ種別');
  });

  test('CONNECTING 中の close は send しない（B11）', () => {
    const { socket, session } = setup();
    expect(() => session.close()).not.toThrow();
    expect(socket.sent).toEqual([]);
    expect(socket.closed).toBe(true);
  });

  test('OPEN 中の close は leave を送る', () => {
    const { socket, session } = setup();
    socket.open();
    session.close();
    expect(JSON.parse(socket.sent.at(-1)!)).toEqual({ type: 'leave', roomId: 'room"1', userId: 'u1' });
  });

  test('未接続での sendAction は notice', () => {
    const { session, notices } = setup();
    session.sendAction(drawAction);
    expect(notices).toHaveLength(1);
  });
});

describe('LocalRoomApi', () => {
  test('席に入ると一覧に反映、埋まった席は拒否', async () => {
    const api = new LocalRoomApi(user, ['r']);
    await api.enterRoom('r', 0, user);
    expect((await api.listRooms())[0].players[0]).toBe('ユーザー1');
    await expect(api.enterRoom('r', 0, { userId: 'u2', userName: '別人' })).rejects.toThrow();
  });
});
