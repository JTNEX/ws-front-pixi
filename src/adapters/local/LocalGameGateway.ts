import type { Game } from '../../core/game';
import type { ConnectParams, GameGateway, GameListener, GameSession, SeatChoice } from '../../core/ports';
import type { ServerMessage } from '../../core/protocol';
import { handleAction, startGame } from '../../core/room';
import type { Random } from '../../core/rng';
import { viewFor } from '../../core/view';
import { secureRandom } from '../secureRandom';
import { sampleGame } from './sampleDeck';

/** 1 本の接続（同じ listener で 2 回つないでも別の接続として扱う） */
interface Connection {
  readonly listener: GameListener;
  readonly seat: SeatChoice;
}

interface LocalRoom {
  game: Game;
  readonly connections: Set<Connection>;
}

/** 配信するメッセージは複製する。ビューは権威側の Game と配列を共有しているので、受け手が書き換えても権威側が壊れないように */
const copy = (m: ServerMessage): ServerMessage => JSON.parse(JSON.stringify(m)) as ServerMessage;

/**
 * バックエンド無しで動くインメモリのゲームサーバ。
 * 権威側の盤面（全情報）と乱数はここだけが持ち、core の handleAction で検証・適用してから、
 * 接続ごとにその席から見えるビュー（viewFor）を配信する。
 * イベントは非同期に配送して、実際のネットワークと同じ順序の性質にそろえる。
 * 注意: 同じタブの中で動くので、開発用であり秘匿は成り立たない（plan P7 範囲外）。
 */
export class LocalGameGateway implements GameGateway {
  private readonly rooms = new Map<string, LocalRoom>();

  constructor(
    private readonly createGame: () => Game = sampleGame,
    private readonly schedule: (fn: () => void) => void = (fn) => setTimeout(fn, 0),
    /** シャッフルの乱数。権威側だけが持ち、外には出さない */
    private readonly random: Random = secureRandom,
  ) {}

  connect({ roomId, seat }: ConnectParams, listener: GameListener): GameSession {
    const conn: Connection = { listener, seat };
    let room: LocalRoom;
    try {
      room = this.room(roomId);
    } catch (e) {
      listener.onStatus('closed');
      listener.onNotice(`ゲームを開始できません: ${e instanceof Error ? e.message : String(e)}`);
      return { sendAction: () => undefined, close: () => undefined };
    }
    let closed = false;
    const deliver = (to: Connection, fn: (l: GameListener) => void) =>
      this.schedule(() => {
        if (room.connections.has(to)) fn(to.listener);
      });

    room.connections.add(conn);
    listener.onStatus('connecting');
    // 接続した時点の盤面を同期的に確定させる（配送までの間の操作で、送る盤面が変わらないように）
    const snapshot = copy({ type: 'snapshot', game: viewFor(room.game, seat) });
    deliver(conn, (l) => {
      l.onStatus('open');
      l.onMessage(snapshot);
    });

    return {
      sendAction: (action) => {
        if (closed) return;
        let r: ReturnType<typeof handleAction>;
        try {
          r = handleAction(room.game, seat, action, this.random);
        } catch (e) {
          // 乱数源がないなど。クリックした人に理由を返す（例外をハンドラまで飛ばさない）
          const message = `サーバ内部エラー: ${e instanceof Error ? e.message : String(e)}`;
          deliver(conn, (l) => l.onMessage({ type: 'error', message }));
          return;
        }
        if (!r.ok) {
          const message = r.error;
          deliver(conn, (l) => l.onMessage({ type: 'error', message }));
          return;
        }
        const { game, log } = r.value;
        room.game = game;
        // ビューは今の盤面から同期的に作る（配送時に作ると、後の操作の結果が混ざる）
        for (const c of Array.from(room.connections)) {
          const m = copy({ type: 'update', game: viewFor(game, c.seat), log });
          deliver(c, (l) => l.onMessage(m));
        }
      },
      close: () => {
        if (closed) return;
        closed = true;
        room.connections.delete(conn);
        listener.onStatus('closed');
      },
    };
  }

  private room(roomId: string): LocalRoom {
    let room = this.rooms.get(roomId);
    if (!room) {
      room = { game: startGame(this.createGame(), this.random), connections: new Set() };
      this.rooms.set(roomId, room);
    }
    return room;
  }
}
