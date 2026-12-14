import { Link, useParams, useSearchParams } from 'react-router-dom';
import { isSeat, type Seat } from '../../core/board';
import { BoardStage } from '../board/BoardStage';
import { MoveControls } from '../components/MoveControls';
import { ProcedureControls } from '../components/ProcedureControls';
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

  // 要求した席のビューだけを表示する（席を切り替えた直後に、前の席のビューを出さない）
  const game = state.game && state.game.viewer === (seat ?? 'observer') ? state.game : null;

  if (error) return <p role="alert">ユーザー情報を取得できません: {error}</p>;

  return (
    <div style={{ display: 'flex', gap: 16, padding: 8 }}>
      <div>
        <p>
          部屋 {roomId} / {seat === null ? '観戦' : `P${seat}`} / 接続: {state.status}{' '}
          {/* 1 人で両席を回すための切り替え（権限の検査は権威側が行う） */}
          {([0, 1] as const)
            .filter((s) => s !== seat)
            .map((s) => (
              <Link key={s} to={`/game/${encodeURIComponent(roomId)}?seat=${s}`} style={{ marginLeft: 8 }}>
                P{s} に切り替え
              </Link>
            ))}
        </p>
        {game ? <BoardStage board={game.players} viewpoint={seat ?? 0} /> : <p>盤面を待っています…</p>}
        {seat !== null && (
          <>
            <MoveControls seat={seat} onMove={(move) => perform({ type: 'move', move })} />
            {game && <ProcedureControls seat={seat} game={game} onAction={perform} />}
            {game && <StageControls seat={seat} board={game.players[seat]} onAction={perform} />}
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
