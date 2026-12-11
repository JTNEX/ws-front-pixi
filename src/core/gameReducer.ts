import { applyAction, describeAction, describeActionError, type Board } from './board';
import type { ServerMessage } from './protocol';

export type ConnectionStatus = 'connecting' | 'open' | 'closed';

export interface GameState {
  readonly status: ConnectionStatus;
  /** snapshot を受け取るまでは null */
  readonly board: Board | null;
  readonly log: readonly string[];
}

export type GameEvent =
  | { readonly type: 'server'; readonly message: ServerMessage }
  | { readonly type: 'status'; readonly status: ConnectionStatus }
  /** 通信層からの通知（受信エラー・送信不可など）。ログに残すだけ。 */
  | { readonly type: 'notice'; readonly text: string };

export const initialGameState: GameState = { status: 'connecting', board: null, log: [] };

const MAX_LOG = 100;
const appendLog = (s: GameState, line: string): GameState => ({ ...s, log: [...s.log, line].slice(-MAX_LOG) });

export function gameReducer(state: GameState, event: GameEvent): GameState {
  switch (event.type) {
    case 'status':
      return state.status === event.status ? state : { ...state, status: event.status };
    case 'notice':
      return appendLog(state, event.text);
    case 'server': {
      const m = event.message;
      switch (m.type) {
        case 'snapshot':
          return appendLog({ ...state, board: m.board }, '盤面を受信しました');
        case 'error':
          return appendLog(state, `サーバ: ${m.message}`);
        case 'applied': {
          if (!state.board) return appendLog(state, '盤面の受信前に操作を受け取りました');
          const r = applyAction(state.board, m.action);
          if (!r.ok) return appendLog(state, `操作を適用できません: ${describeActionError(r.error)}`);
          return appendLog({ ...state, board: r.value }, describeAction(m.action));
        }
      }
    }
  }
}
