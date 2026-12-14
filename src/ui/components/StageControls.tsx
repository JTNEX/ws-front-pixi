import type { Action } from '../../core/actions';
import { ENCORE_COST, ORIENTATIONS, type Orientation, type Seat } from '../../core/board';
import { visibleCards, type PlayerView } from '../../core/view';

const LABEL: Record<Orientation, string> = { stand: 'スタンド', rest: 'レスト', reverse: 'リバース' };

interface Props {
  seat: Seat;
  board: PlayerView;
  onAction: (action: Action) => void;
}

/** 舞台のキャラの向きの変更と、基本のアンコール（ストック 3 枚）の操作 */
export function StageControls({ seat, board, onAction }: Props) {
  const encorable = Object.entries(board.encoreSlots)
    .map(([instanceId, slot]) => ({ slot, card: visibleCards(board.piles.waitingRoom).find((c) => c.instanceId === instanceId) }))
    .filter((e): e is { slot: number; card: NonNullable<typeof e.card> } => e.card !== undefined);
  const canPay = board.piles.stock.count >= ENCORE_COST;

  return (
    <div>
      <fieldset style={{ display: 'inline-block' }}>
        <legend>舞台の向き</legend>
        {board.stage.map((sc, slot) =>
          sc ? (
            <label key={slot} style={{ marginRight: 8 }}>
              {slot}: {sc.card.name}{' '}
              <select
                aria-label={`stage[${slot}] の向き`}
                value={sc.orientation}
                onChange={(e) => onAction({ type: 'orient', seat, slot, orientation: e.target.value as Orientation })}
              >
                {ORIENTATIONS.map((o) => (
                  <option key={o} value={o}>
                    {LABEL[o]}
                  </option>
                ))}
              </select>
            </label>
          ) : null,
        )}
      </fieldset>
      {encorable.length > 0 && (
        <fieldset style={{ display: 'inline-block' }}>
          <legend>アンコール（ストック {ENCORE_COST} 枚・現在 {board.piles.stock.count} 枚）</legend>
          {encorable.map(({ slot, card }) => (
            <button
              key={card.instanceId}
              type="button"
              disabled={!canPay}
              onClick={() => onAction({ type: 'encore', seat, instanceId: card.instanceId })}
            >
              {card.name} を stage[{slot}] へアンコール
            </button>
          ))}
        </fieldset>
      )}
    </div>
  );
}
