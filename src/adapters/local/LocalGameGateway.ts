import type { Game } from '../../core/game';
import type { ConnectParams, GameGateway, GameListener, GameSession, SeatChoice } from '../../core/ports';
import { handleAction } from '../../core/room';
import type { Random } from '../../core/rng';
import { viewFor } from '../../core/view';
import { secureRandom } from '../secureRandom';
import { sampleGame } from './sampleDeck';

interface LocalRoom {
  game: Game;
  /** 接続 → その接続の席（送るビューを席ごとに作るため） */
  readonly listeners: Map<GameListener, SeatChoice>;
}

/**
 * バックエンド無しで動くインメモリのゲームサーバ。
 * 権威側の盤面（全情報）と乱数はここだけが持ち、core の handleAction で検証・適用してから、
 * 接続ごとにその席から見えるビュー（viewFor）を配信する。
 * イベントは非同期に配送して、実際のネットワークと同じ順序の性質にそろえる。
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
    const room = this.room(roomId);
    let closed = false;
    const deliver = (fn: (l: GameListener) => void, to: readonly GameListener[]) =>
      this.schedule(() => {
        for (const l of to) if (room.listeners.has(l)) fn(l);
      });

    room.listeners.set(listener, seat);
    listener.onStatus('connecting');
    // 接続した時点の盤面を同期的に確定させる（配送までの間の操作で、送る盤面が変わらないように）
    const snapshot = viewFor(room.game, seat);
    deliver((l) => {
      l.onStatus('open');
      l.onMessage({ type: 'snapshot', game: snapshot });
    }, [listener]);

    return {
      sendAction: (action) => {
        if (closed) return;
        const r = handleAction(room.game, seat, action, this.random);
        if (!r.ok) {
          const message = r.error;
          deliver((l) => l.onMessage({ type: 'error', message }), [listener]);
          return;
        }
        const { game, log } = r.value;
        room.game = game;
        // ビューは今の盤面から同期的に作る（配送時に作ると、後の操作の結果が混ざる）
        for (const [l, s] of Array.from(room.listeners)) {
          const view = viewFor(game, s);
          deliver((x) => x.onMessage({ type: 'update', game: view, log }), [l]);
        }
      },
      close: () => {
        if (closed) return;
        closed = true;
        room.listeners.delete(listener);
        listener.onStatus('closed');
      },
    };
  }

  private room(roomId: string): LocalRoom {
    let room = this.rooms.get(roomId);
    if (!room) {
      room = { game: this.createGame(), listeners: new Map() };
      this.rooms.set(roomId, room);
    }
    return room;
  }
}
