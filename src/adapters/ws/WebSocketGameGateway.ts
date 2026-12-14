import { parseServerMessage, serializeClientMessage, type ClientMessage } from '../../core/protocol';
import type { ConnectParams, GameGateway, GameListener, GameSession } from '../../core/ports';

/** テストで差し替えるための最小限の WebSocket の形 */
export interface SocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

const OPEN = 1;

export class WebSocketGameGateway implements GameGateway {
  constructor(
    private readonly url: string,
    private readonly createSocket: (url: string) => SocketLike = (u) => new WebSocket(u) as unknown as SocketLike,
  ) {}

  connect({ roomId, user, seat }: ConnectParams, listener: GameListener): GameSession {
    const socket = this.createSocket(this.url);
    let closed = false;
    const send = (m: ClientMessage) => socket.send(serializeClientMessage(m));

    listener.onStatus('connecting');
    socket.onopen = () => {
      if (closed) return;
      listener.onStatus('open');
      send({ type: 'join', roomId, userId: user.userId, seat });
    };
    socket.onmessage = (ev) => {
      if (closed) return;
      if (typeof ev.data !== 'string') return listener.onNotice('文字列以外のメッセージを無視しました');
      const r = parseServerMessage(ev.data);
      if (!r.ok) return listener.onNotice(`受信エラー: ${r.error}`);
      // 別の席のビューが届いたら表示しない（サーバのバグで他人の手札を見せない）
      if (r.value.type !== 'error' && r.value.game.viewer !== seat) return listener.onNotice('受信エラー: 別の席のビューを受信しました');
      listener.onMessage(r.value);
    };
    socket.onclose = () => {
      if (!closed) listener.onStatus('closed');
    };
    socket.onerror = () => {
      if (!closed) listener.onNotice('通信エラーが発生しました');
    };

    return {
      sendAction: (action) => {
        if (closed || socket.readyState !== OPEN) {
          listener.onNotice('未接続のため操作を送信できませんでした');
          return;
        }
        send({ type: 'action', roomId, action });
      },
      close: () => {
        if (closed) return;
        closed = true;
        // CONNECTING 中に send すると InvalidStateError になる（StrictMode の二重 mount で起きていた）
        if (socket.readyState === OPEN) send({ type: 'leave', roomId, userId: user.userId });
        socket.close();
      },
    };
  }
}
