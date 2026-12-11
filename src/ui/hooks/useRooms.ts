import { useCallback, useEffect, useState } from 'react';
import type { RoomSummary, SeatChoice, User } from '../../core/ports';
import { useServices } from '../services';

export function useRooms() {
  const { roomApi } = useServices();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setRooms(await roomApi.listRooms());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [roomApi]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** 入室が成功したら true。失敗時は error に理由を入れる。 */
  const enter = useCallback(
    async (roomId: string, seat: SeatChoice, user: User): Promise<boolean> => {
      try {
        await roomApi.enterRoom(roomId, seat, user);
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        return false;
      }
    },
    [roomApi],
  );

  return { rooms, error, reload, enter };
}
