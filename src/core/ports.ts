/** 外部との境界。core はこの型だけを定義し、実装は adapters にある。 */
import type { Action } from './actions';
import type { Seat } from './board';
import type { ConnectionStatus } from './gameReducer';
import type { ServerMessage } from './protocol';

export interface User {
  readonly userId: string;
  readonly userName: string;
}

export interface GameListener {
  onMessage(message: ServerMessage): void;
  onStatus(status: ConnectionStatus): void;
  /** 受信メッセージの検証失敗や送信不可などの通知 */
  onNotice(text: string): void;
}

export interface GameSession {
  sendAction(action: Action): void;
  close(): void;
}

export type SeatChoice = Seat | 'observer';

export interface ConnectParams {
  readonly roomId: string;
  readonly user: User;
  /** この接続が操作できる席。'observer' は操作不可。 */
  readonly seat: SeatChoice;
}

export interface GameGateway {
  connect(params: ConnectParams, listener: GameListener): GameSession;
}

export interface RoomSummary {
  readonly roomId: string;
  readonly players: Readonly<Record<Seat, string | null>>;
  readonly observers: number;
}

export interface RoomApi {
  /** ログインページの URL。ローカル実装では null（ログイン不要）。 */
  loginUrl(): string | null;
  me(): Promise<User>;
  listRooms(): Promise<RoomSummary[]>;
  enterRoom(roomId: string, seat: SeatChoice, user: User): Promise<void>;
}
