import axios, { type AxiosInstance } from 'axios';
import type { Seat } from '../../core/board';
import type { RoomApi, RoomSummary, SeatChoice, User } from '../../core/ports';

/** 旧バックエンドのレスポンス形（推定）。ここで core の型へ変換する。 */
interface RawRoom {
  id: string;
  player0?: string | null;
  player1?: string | null;
  observers?: number;
}
interface RawUser {
  userId?: string;
  id?: string;
  userName: string;
}

export class HttpRoomApi implements RoomApi {
  private readonly http: AxiosInstance;

  constructor(private readonly baseUrl: string, http?: AxiosInstance) {
    // withCredentials は config に置く（旧実装はリクエストボディに入れていたため Cookie が送られていなかった）
    this.http = http ?? axios.create({ baseURL: baseUrl, withCredentials: true });
  }

  loginUrl(): string {
    return `${this.baseUrl}/auth/login`;
  }

  async me(): Promise<User> {
    const { data } = await this.http.get<RawUser>('/user/me');
    const userId = data.userId ?? data.id;
    if (!userId) throw new Error('ユーザー ID がありません');
    return { userId, userName: data.userName };
  }

  async listRooms(): Promise<RoomSummary[]> {
    const { data } = await this.http.get<RawRoom[]>('/rooms/list');
    return data.map((r) => ({
      roomId: r.id,
      players: { 0: r.player0 ?? null, 1: r.player1 ?? null },
      observers: r.observers ?? 0,
    }));
  }

  async enterRoom(roomId: string, seat: SeatChoice, user: User): Promise<void> {
    const playerNumber: Seat | -1 = seat === 'observer' ? -1 : seat;
    await this.http.post(`/rooms/enter/${encodeURIComponent(roomId)}`, {
      playerId: user.userId,
      playerName: user.userName,
      playerNumber,
    });
  }
}
