import { applyAction, describeActionError, logLines } from './actions';
import type { Game } from './game';
import type { ServerMessage } from './protocol';

export type ConnectionStatus = 'connecting' | 'open' | 'closed';

export interface GameState {
  readonly status: ConnectionStatus;
  /** snapshot を受け取るまでは null */
  readonly game: Game | null;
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
      return state.status === event.status ? state : { ...state, status: event.status };
    case 'notice':
      return appendLog(state, event.text);
    case 'server': {
      const m = event.message;
      switch (m.type) {
        case 'snapshot':
          return appendLog({ ...state, game: m.game }, '盤面を受信しました');
        case 'error':
          return appendLog(state, `サーバ: ${m.message}`);
        case 'applied': {
          if (!state.game) return appendLog(state, '盤面の受信前に操作を受け取りました');
          const r = applyAction(state.game, m.action, m.seed);
          if (!r.ok) return appendLog(state, `操作を適用できません: ${describeActionError(r.error)}`);
          return appendLog({ ...state, game: r.value.game }, ...logLines(m.action, r.value));
        }
      }
    }
  }
}
