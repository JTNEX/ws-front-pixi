import type { ServerMessage } from './protocol';
import type { GameView } from './view';

export type ConnectionStatus = 'connecting' | 'open' | 'closed';

export interface GameState {
  readonly status: ConnectionStatus;
  /** この席から見える盤面。snapshot を受け取るまでは null（クライアントは全情報の Game を持たない） */
  readonly game: GameView | null;
  readonly log: readonly string[];
}

export type GameEvent =
  | { readonly type: 'server'; readonly message: ServerMessage }
  | { readonly type: 'status'; readonly status: ConnectionStatus }
  /** 通信層からの通知（受信エラー・送信不可など）。ログに残すだけ。 */
  | { readonly type: 'notice'; readonly text: string };

export const initialGameState: GameState = { status: 'connecting', game: null, log: [] };

const MAX_LOG = 100;
const appendLog = (s: GameState, ...lines: string[]): GameState => ({ ...s, log: [...s.log, ...lines].slice(-MAX_LOG) });

export function gameReducer(state: GameState, event: GameEvent): GameState {
  switch (event.type) {
    case 'status':
      if (state.status === event.status) return state;
      // 接続し直すとき（席の切り替えなど）は前の席のビューを捨てる。残すと、前の席の手札が表向きのまま見え続ける
      return event.status === 'connecting' ? { ...state, status: event.status, game: null } : { ...state, status: event.status };
    case 'notice':
      return appendLog(state, event.text);
    case 'server': {
      const m = event.message;
      switch (m.type) {
        case 'snapshot':
          return appendLog({ ...state, game: m.game }, '盤面を受信しました');
        case 'error':
          return appendLog(state, `サーバ: ${m.message}`);
        case 'update':
          return appendLog({ ...state, game: m.game }, ...m.log);
      }
    }
  }
}
