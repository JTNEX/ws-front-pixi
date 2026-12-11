import { useNavigate } from 'react-router-dom';
import type { SeatChoice } from '../../core/ports';
import { Header } from '../components/Header';
import { RoomTable } from '../components/RoomTable';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { useRooms } from '../hooks/useRooms';

export function RoomPage() {
  const { user, error: userError } = useCurrentUser();
  const { rooms, error, enter } = useRooms();
  const navigate = useNavigate();

  if (userError) return <p role="alert">ユーザー情報を取得できません: {userError}</p>;
  if (!user) return <p>読み込み中…</p>;

  const onEnter = async (roomId: string, seat: SeatChoice) => {
    // 入室が成功してから遷移する（旧実装は Link とリクエストが競合していた）
    if (await enter(roomId, seat, user)) navigate(`/game/${encodeURIComponent(roomId)}?seat=${seat}`);
  };

  return (
    <div>
      <Header user={user} />
      {error && <p role="alert">{error}</p>}
      <RoomTable rooms={rooms} onEnter={onEnter} />
    </div>
  );
}
