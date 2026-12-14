import { useState } from 'react';
import type { Action } from '../../core/actions';
import type { Seat } from '../../core/board';
import { PHASE_LABEL, type Game } from '../../core/game';
import { levelUpCandidates, needsLevelUp } from '../../core/procedures';

interface Props {
  seat: Seat;
  game: Game;
  onAction: (action: Action) => void;
}

function CountInput({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <input
      aria-label={label}
      type="number"
      min={1}
      max={50}
      value={value}
      onChange={(e) => onChange(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
      style={{ width: '3.5em' }}
    />
  );
}

/** ターンとフェイズの表示、WS の定型処理（ドロー・ダメージ・レベルアップなど）のボタン */
export function ProcedureControls({ seat, game, onAction }: Props) {
  const me = game.players[seat];
  const { turn } = game;
  const myTurn = turn.active === seat;
  const [payCount, setPayCount] = useState(1);
  const [damageCount, setDamageCount] = useState(1);
  const [clockId, setClockId] = useState('');
  const [mulliganIds, setMulliganIds] = useState<string[]>([]);
  const hand = me.piles.hand;
  const clockTarget = hand.some((c) => c.instanceId === clockId) ? clockId : hand[0]?.instanceId ?? '';

  return (
    <div style={{ textAlign: 'left' }}>
      <fieldset>
        <legend>進行</legend>
        <strong>
          ターン {turn.number} / P{turn.active} のターン / {PHASE_LABEL[turn.phase]}
        </strong>{' '}
        <button type="button" disabled={!myTurn} onClick={() => onAction({ type: 'nextPhase', seat })}>
          次のフェイズへ
        </button>
        {!myTurn && <span> （相手のターン）</span>}
      </fieldset>

      {turn.phase === 'setup' && (
        <fieldset>
          <legend>準備（シャッフル → 5 枚ドロー → マリガン）</legend>
          <button type="button" onClick={() => onAction({ type: 'shuffleDeck', seat })}>山札をシャッフル</button>
          <button type="button" onClick={() => onAction({ type: 'draw', seat, count: 5 })}>5 枚ドロー</button>{' '}
          {hand.map((c) => (
            <label key={c.instanceId} style={{ marginRight: 6 }}>
              <input
                type="checkbox"
                checked={mulliganIds.includes(c.instanceId)}
                onChange={(e) =>
                  setMulliganIds((ids) => (e.target.checked ? [...ids, c.instanceId] : ids.filter((x) => x !== c.instanceId)))
                }
              />
              {c.name}
            </label>
          ))}
          {hand.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onAction({ type: 'mulligan', seat, instanceIds: mulliganIds.filter((id) => hand.some((c) => c.instanceId === id)) });
                setMulliganIds([]);
              }}
            >
              選んだカードでマリガン
            </button>
          )}
        </fieldset>
      )}

      <fieldset>
        <legend>定型処理</legend>
        <button type="button" onClick={() => onAction({ type: 'draw', seat, count: 1 })}>1 枚ドロー</button>
        <button type="button" onClick={() => onAction({ type: 'shuffleDeck', seat })}>シャッフル</button>
        <button type="button" onClick={() => onAction({ type: 'triggerCheck', seat })}>トリガーチェック</button>{' '}
        <CountInput label="払うストックの枚数" value={payCount} onChange={setPayCount} />
        <button type="button" disabled={me.piles.stock.length < payCount} onClick={() => onAction({ type: 'payStock', seat, count: payCount })}>
          ストックを払う
        </button>{' '}
        <CountInput label="受けるダメージ" value={damageCount} onChange={setDamageCount} />
        <button type="button" onClick={() => onAction({ type: 'damage', seat, amount: damageCount })}>
          ダメージを受ける
        </button>
      </fieldset>

      <fieldset>
        <legend>クロック（手札 1 枚をクロックへ置き 2 枚ドロー）</legend>
        <select aria-label="クロックに置くカード" value={clockTarget} onChange={(e) => setClockId(e.target.value)} disabled={hand.length === 0}>
          {hand.map((c) => (
            <option key={c.instanceId} value={c.instanceId}>
              {c.name}
            </option>
          ))}
        </select>
        <button type="button" disabled={!clockTarget} onClick={() => onAction({ type: 'clockFromHand', seat, instanceId: clockTarget })}>
          クロック
        </button>
      </fieldset>

      {needsLevelUp(me) && (
        <fieldset role="alert" style={{ borderColor: 'crimson' }}>
          <legend>レベルアップ待ち（クロックの古い 7 枚から 1 枚を選ぶ）</legend>
          {levelUpCandidates(me).map((c) => (
            <button key={c.instanceId} type="button" onClick={() => onAction({ type: 'levelUp', seat, instanceId: c.instanceId })}>
              {c.name}
            </button>
          ))}
        </fieldset>
      )}
    </div>
  );
}
