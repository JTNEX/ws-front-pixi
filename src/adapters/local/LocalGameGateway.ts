import { applyMove, describeMoveError, type Board } from '../../core/board';
import type { GameGateway, GameListener, GameSession, User } from '../../core/ports';
import { sampleBoard } from './sampleDeck';

interface LocalRoom {
  board: Board;
  readonly listeners: Set<GameListener>;
}

/**
 * バックエンド無しで動くインメモリのゲームサーバ。
 * 権威側の盤面を持ち、core の applyMove で検証してから全接続へ配信する（クライアントと同じロジックを共有する）。
 * イベントは非同期に配送して、実際のネットワークと同じ順序の性質にそろえる。
 */
export class LocalGameGateway implements GameGateway {
  private readonly rooms = new Map<string, LocalRoom>();

  constructor(
    private readonly createBoard: () => Board = sampleBoard,
    private readonly schedule: (fn: () => void) => void = (fn) => setTimeout(fn, 0),
  ) {}

  connect({ roomId }: { roomId: string; user: User }, listener: GameListener): GameSession {
    const room = this.room(roomId);
    let closed = false;
    const deliver = (fn: (l: GameListener) => void, to: readonly GameListener[]) =>
      this.schedule(() => {
        for (const l of to) if (room.listeners.has(l)) fn(l);
      });

    room.listeners.add(listener);
    listener.onStatus('connecting');
    deliver((l) => {
      l.onStatus('open');
      l.onMessage({ type: 'snapshot', board: room.board });
    }, [listener]);

    return {
      sendMove: (move) => {
        if (closed) return;
        const r = applyMove(room.board, move);
        if (!r.ok) {
          deliver((l) => l.onMessage({ type: 'error', message: describeMoveError(r.error) }), [listener]);
          return;
        }
        room.board = r.value;
        deliver((l) => l.onMessage({ type: 'moved', move }), Array.from(room.listeners));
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
      room = { board: this.createBoard(), listeners: new Set() };
      this.rooms.set(roomId, room);
    }
    return room;
  }
}
