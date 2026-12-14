import type { Action } from '../core/actions';
import { emptyBoard, type Move } from '../core/board';
import { newGame } from '../core/game';
import { mulberry32 } from '../core/rng';
import { viewFor } from '../core/view';
import type { GameListener } from '../core/ports';
import type { ServerMessage } from '../core/protocol';
import { makeCard } from '../testing/fixtures';
import { readConfig } from './config';
import { makeSecureRandom } from './secureRandom';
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
    const gw = new LocalGameGateway(game, syncSchedule, mulberry32(SEED));
    const a = recorder();
    const b = recorder();
    const sa = gw.connect({ roomId: 'r', user, seat: 0 }, a.listener);
    gw.connect({ roomId: 'r', user, seat: 0 }, b.listener);
    sa.sendAction(drawAction);
    expect(a.statuses).toEqual(['connecting', 'open']);
    expect(a.messages.map((m) => m.type)).toEqual(['snapshot', 'update']);
    expect(b.messages.map((m) => m.type)).toEqual(['snapshot', 'update']);
  });

  test('不正な move は送信元にだけ error', () => {
    const gw = new LocalGameGateway(game, syncSchedule, mulberry32(SEED));
    const a = recorder();
    const b = recorder();
    const sa = gw.connect({ roomId: 'r', user, seat: 0 }, a.listener);
    gw.connect({ roomId: 'r', user, seat: 0 }, b.listener);
    sa.sendAction(drawAction);
    sa.sendAction(drawAction); // 山札は 1 枚なので 2 回目は失敗
    expect(a.messages.at(-1)?.type).toBe('error');
    expect(b.messages.map((m) => m.type)).toEqual(['snapshot', 'update']);
  });

  test('close 後は配信されない（遅延配送中に閉じても）', () => {
    const queue: (() => void)[] = [];
    const gw = new LocalGameGateway(game, (fn) => queue.push(fn), mulberry32(SEED));
    const a = recorder();
    const s = gw.connect({ roomId: 'r', user, seat: 0 }, a.listener);
    s.close();
    queue.forEach((fn) => fn());
    expect(a.messages).toEqual([]);
    expect(a.statuses).toEqual(['connecting', 'closed']);
  });

  test('接続直後に別の接続が move しても二重適用されない（snapshot は接続時点で確定）', () => {
    const queue: (() => void)[] = [];
    const gw = new LocalGameGateway(game, (fn) => queue.push(fn), mulberry32(SEED));
    const a = recorder();
    const late = recorder();
    const sa = gw.connect({ roomId: 'r', user, seat: 0 }, a.listener);
    gw.connect({ roomId: 'r', user, seat: 1 }, late.listener); // snapshot は配送待ち
    sa.sendAction(drawAction); // その間に move
    queue.forEach((fn) => fn());
    const snap = late.messages[0];
    expect(snap.type).toBe('snapshot');
    if (snap.type !== 'snapshot') return;
    expect(snap.game.players[0].piles.deck.count).toBe(1); // move 前の盤面
    const upd = late.messages[1];
    expect(upd.type === 'update' && upd.log[0]).toBe('P0: deck[0] → hand');
  });

  test('自分の席以外・観戦者の move は拒否', () => {
    const gw = new LocalGameGateway(game, syncSchedule, mulberry32(SEED));
    const p1 = recorder();
    const obs = recorder();
    gw.connect({ roomId: 'r', user, seat: 1 }, p1.listener).sendAction(drawAction);
    gw.connect({ roomId: 'r', user, seat: 'observer' }, obs.listener).sendAction(drawAction);
    expect(p1.messages.at(-1)).toMatchObject({ type: 'error' });
    expect(obs.messages.at(-1)).toMatchObject({ type: 'error' });
  });

  describe('隠蔽情報（席ごとのビュー）', () => {
    const secret = makeCard({ name: 'ヒミツの手札' });
    const deckCard = makeCard({ name: 'ヒミツの山札' });
    const stockCard = makeCard({ name: 'ヒミツのストック' });
    const hidden = () => {
      const b = emptyBoard();
      return newGame({ ...b, 0: { ...b[0], piles: { ...b[0].piles, hand: [secret], deck: [deckCard, makeCard()], stock: [stockCard] } } });
    };
    const connectAll = () => {
      const gw = new LocalGameGateway(hidden, syncSchedule, mulberry32(SEED));
      const p0 = recorder();
      const p1 = recorder();
      const obs = recorder();
      const s0 = gw.connect({ roomId: 'r', user, seat: 0 }, p0.listener);
      gw.connect({ roomId: 'r', user, seat: 1 }, p1.listener);
      gw.connect({ roomId: 'r', user, seat: 'observer' }, obs.listener);
      return { s0, p0, p1, obs };
    };
    const raw = (r: ReturnType<typeof recorder>) => JSON.stringify(r.messages);

    test('相手と観戦者には手札・山札・ストックの中身も instanceId も送らない', () => {
      const { s0, p0, p1, obs } = connectAll();
      s0.sendAction({ type: 'shuffleDeck', seat: 0 });
      for (const r of [p1, obs]) {
        for (const c of [secret, deckCard, stockCard]) {
          expect(raw(r)).not.toContain(c.instanceId);
          expect(raw(r)).not.toContain(c.name);
        }
        expect(r.messages.map((m) => m.type)).toEqual(['snapshot', 'update']);
      }
      // 自分の手札だけは見える。自分の山札とストックも中身は見えない
      expect(raw(p0)).toContain(secret.name);
      expect(raw(p0)).not.toContain(deckCard.name);
      expect(raw(p0)).not.toContain(stockCard.name);
      // 開始時に非公開ゾーンの ID は不透明なものに振り直される（デッキリスト上の位置を読ませない）
      expect(raw(p0)).not.toContain(JSON.stringify(secret.instanceId));
    });

    test('枚数は全員に見える', () => {
      const { p1 } = connectAll();
      const snap = p1.messages[0];
      if (snap.type !== 'snapshot') throw new Error('snapshot ではない');
      expect(snap.game.viewer).toBe(1);
      expect(snap.game.players[0].piles.hand).toEqual({ count: 1, cards: null });
      expect(snap.game.players[0].piles.deck).toEqual({ count: 2, cards: null });
      expect(snap.game.players[0].piles.stock).toEqual({ count: 1, cards: null });
    });

    test('seed はどの接続にも送らない', () => {
      const { s0, p0, p1 } = connectAll();
      s0.sendAction({ type: 'shuffleDeck', seat: 0 });
      for (const r of [p0, p1]) expect(raw(r)).not.toContain('seed');
    });
  });

  test('同じ listener で 2 回つないでも別の接続として扱う（片方を閉じてももう片方に届く）', () => {
    const gw = new LocalGameGateway(game, syncSchedule, mulberry32(SEED));
    const a = recorder();
    const first = gw.connect({ roomId: 'r', user, seat: 0 }, a.listener);
    gw.connect({ roomId: 'r', user, seat: 1 }, a.listener);
    first.close();
    gw.connect({ roomId: 'r', user, seat: 0 }, recorder().listener).sendAction(drawAction);
    const last = a.messages.at(-1);
    expect(last?.type === 'update' && last.game.viewer).toBe(1);
  });

  test('乱数源がなくても例外をハンドラまで飛ばさず、本人に error を返す', () => {
    const broken = () => {
      throw new Error('乱数なし');
    };
    const threeCards = () => {
      const b = emptyBoard();
      return newGame({ ...b, 0: { ...b[0], piles: { ...b[0].piles, deck: [makeCard(), makeCard(), makeCard()] } } });
    };
    const gw = new LocalGameGateway(threeCards, syncSchedule, mulberry32(SEED));
    const a = recorder();
    const s = gw.connect({ roomId: 'r', user, seat: 0 }, a.listener);
    // 部屋を作った後で乱数が壊れた場合（シャッフルには 2 枚以上が要る）
    (gw as unknown as { random: () => number }).random = broken;
    expect(() => s.sendAction({ type: 'shuffleDeck', seat: 0 })).not.toThrow();
    expect(a.messages.at(-1)).toMatchObject({ type: 'error', message: expect.stringContaining('乱数なし') });
    // 部屋を作れない場合も例外にしない
    const gw2 = new LocalGameGateway(threeCards, syncSchedule, broken);
    const b = recorder();
    expect(() => gw2.connect({ roomId: 'r', user, seat: 0 }, b.listener)).not.toThrow();
    expect(b.notices[0]).toContain('ゲームを開始できません');
  });

  test('配信するビューは複製（受け手が書き換えても権威側は壊れない）', () => {
    const gw = new LocalGameGateway(game, syncSchedule, mulberry32(SEED));
    const a = recorder();
    gw.connect({ roomId: 'r', user, seat: 0 }, a.listener);
    const snap = a.messages[0];
    if (snap.type !== 'snapshot') throw new Error('snapshot ではない');
    (snap.game.players[0].stage as unknown[])[0] = 'こわす';
    const b = recorder();
    gw.connect({ roomId: 'r', user, seat: 0 }, b.listener);
    const again = b.messages[0];
    expect(again.type === 'snapshot' && again.game.players[0].stage[0]).toBeNull();
  });

  test('既定の乱数は暗号論的乱数（なければ黙って予測可能な乱数に落とさず例外）', () => {
    const r = makeSecureRandom((a) => a.fill(0xffffffff));
    expect(r()).toBeLessThan(1);
    expect(makeSecureRandom((a) => a.fill(0))()).toBe(0);
    expect(() => makeSecureRandom(undefined)()).toThrow('暗号論的乱数');
  });

  test('部屋ごとに盤面が独立', () => {
    const gw = new LocalGameGateway(game, syncSchedule, mulberry32(SEED));
    const a = recorder();
    gw.connect({ roomId: 'r1', user, seat: 0 }, recorder().listener).sendAction(drawAction);
    gw.connect({ roomId: 'r2', user, seat: 0 }, a.listener).sendAction(drawAction);
    expect(a.messages.at(-1)?.type).toBe('update');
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
    const update = { type: 'update', game: viewFor(newGame(emptyBoard()), 0), log: ['x'] };
    socket.receive(JSON.stringify(update));
    socket.receive('{"type":"init"}');
    expect(messages).toEqual([update]);
    expect(notices[0]).toContain('未知のメッセージ種別');
  });

  test('別の席のビューは表示に渡さない', () => {
    const { socket, messages, notices } = setup(); // seat 0 で接続
    socket.open();
    socket.receive(JSON.stringify({ type: 'snapshot', game: viewFor(newGame(emptyBoard()), 1) }));
    expect(messages).toEqual([]);
    expect(notices[0]).toContain('別の席のビュー');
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
