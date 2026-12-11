import type { Seat } from '../../core/board';
import type { RoomApi, RoomSummary, SeatChoice, User } from '../../core/ports';

export class LocalRoomApi implements RoomApi {
  private rooms: RoomSummary[];

  constructor(
    private readonly user: User = { userId: 'local-user', userName: 'ローカルユーザー' },
    roomIds: readonly string[] = ['local-1', 'local-2', 'local-3'],
  ) {
    this.rooms = roomIds.map((roomId) => ({ roomId, players: { 0: null, 1: null }, observers: 0 }));
  }

  loginUrl(): string | null {
    return null;
  }

  async me(): Promise<User> {
    return this.user;
  }

  async listRooms(): Promise<RoomSummary[]> {
    return this.rooms;
  }

  async enterRoom(roomId: string, seat: SeatChoice, user: User): Promise<void> {
    const room = this.rooms.find((r) => r.roomId === roomId);
    if (!room) throw new Error(`部屋 ${roomId} がありません`);
    if (seat !== 'observer' && room.players[seat] !== null && room.players[seat] !== user.userName) {
      throw new Error(`P${seat} は埋まっています`);
    }
    const next: RoomSummary =
      seat === 'observer'
        ? { ...room, observers: room.observers + 1 }
        : { ...room, players: { ...room.players, [seat as Seat]: user.userName } as RoomSummary['players'] };
    this.rooms = this.rooms.map((r) => (r === room ? next : r));
  }
}
