import { useParams, useSearchParams } from 'react-router-dom';
import { isSeat, type Seat } from '../../core/board';
import { BoardStage } from '../board/BoardStage';
import { MoveControls } from '../components/MoveControls';
import { StageControls } from '../components/StageControls';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { useGame } from '../hooks/useGame';

/** "0" か "1" だけを席として受け付ける（Number('') が 0 になる罠を避ける）。それ以外は観戦。 */
export function parseSeat(raw: string | null): Seat | null {
  if (raw === null || !/^[01]$/.test(raw)) return null;
  const n = Number(raw);
  return isSeat(n) ? n : null;
}

export function GamePage() {
  const { roomId = '' } = useParams();
  const [params] = useSearchParams();
  const seat = parseSeat(params.get('seat')); // null = 観戦
  const { user, error } = useCurrentUser();
  const { state, perform } = useGame(roomId, user, seat ?? 'observer');

  if (error) return <p role="alert">ユーザー情報を取得できません: {error}</p>;

  return (
    <div style={{ display: 'flex', gap: 16, padding: 8 }}>
      <div>
        <p>
          部屋 {roomId} / {seat === null ? '観戦' : `P${seat}`} / 接続: {state.status}
        </p>
        {state.board ? <BoardStage board={state.board} viewpoint={seat ?? 0} isPlayer={seat !== null} /> : <p>盤面を待っています…</p>}
        {seat !== null && (
          <>
            <MoveControls seat={seat} onMove={(move) => perform({ type: 'move', move })} />
            {state.board && <StageControls seat={seat} board={state.board[seat]} onAction={perform} />}
          </>
        )}
      </div>
      <ol aria-label="ログ" style={{ maxHeight: 900, overflowY: 'auto', minWidth: 280, textAlign: 'left' }}>
        {state.log.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ol>
    </div>
  );
}
