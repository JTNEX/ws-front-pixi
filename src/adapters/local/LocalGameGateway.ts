import { actionSeat, applyAction, describeActionError } from '../../core/actions';
import type { Game } from '../../core/game';
import type { ConnectParams, GameGateway, GameListener, GameSession } from '../../core/ports';
import { sampleGame } from './sampleDeck';

interface LocalRoom {
  game: Game;
  readonly listeners: Set<GameListener>;
}

/**
 * バックエンド無しで動くインメモリのゲームサーバ。
 * 権威側の盤面を持ち、core の applyAction で検証してから全接続へ配信する（クライアントと同じロジックと seed を共有する）。
 * イベントは非同期に配送して、実際のネットワークと同じ順序の性質にそろえる。
 */
export class LocalGameGateway implements GameGateway {
  private readonly rooms = new Map<string, LocalRoom>();

  constructor(
    private readonly createGame: () => Game = sampleGame,
    private readonly schedule: (fn: () => void) => void = (fn) => setTimeout(fn, 0),
    /** シャッフルの seed。権威側が決めて配信する（クライアントには選ばせない） */
    private readonly nextSeed: () => number = () => Math.floor(Math.random() * 0x100000000),
  ) {}

  connect({ roomId, seat }: ConnectParams, listener: GameListener): GameSession {
    const room = this.room(roomId);
    let closed = false;
    const deliver = (fn: (l: GameListener) => void, to: readonly GameListener[]) =>
      this.schedule(() => {
        for (const l of to) if (room.listeners.has(l)) fn(l);
      });

    room.listeners.add(listener);
    listener.onStatus('connecting');
    // 接続した時点の盤面を同期的に確定させる。配送時に読むと、その間の move が snapshot と moved の両方に入って二重適用される
    const snapshot = room.game;
    deliver((l) => {
      l.onStatus('open');
      l.onMessage({ type: 'snapshot', game: snapshot });
    }, [listener]);

    return {
      sendAction: (action) => {
        if (closed) return;
        const target = actionSeat(action);
        if (target !== seat) {
          deliver((l) => l.onMessage({ type: 'error', message: `P${target} を操作する権限がありません` }), [listener]);
          return;
        }
        const seed = this.nextSeed();
        const r = applyAction(room.game, action, seed);
        if (!r.ok) {
          deliver((l) => l.onMessage({ type: 'error', message: describeActionError(r.error) }), [listener]);
          return;
        }
        room.game = r.value.game;
        deliver((l) => l.onMessage({ type: 'applied', action, seed }), Array.from(room.listeners));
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
      room = { game: this.createGame(), listeners: new Set() };
      this.rooms.set(roomId, room);
    }
    return room;
  }
}
