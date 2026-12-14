import { useState } from 'react';
import type { Action } from '../../core/actions';
import type { Seat } from '../../core/board';
import { PHASE_LABEL } from '../../core/game';
import { levelUpCandidates, MAX_COUNT, needsLevelUp } from '../../core/procedures';
import { visibleCards, type GameView } from '../../core/view';

interface Props {
  seat: Seat;
  /** 自分の席から見えるビュー（自分の手札は見えるが、山札とストックは枚数だけ） */
  game: GameView;
  onAction: (action: Action) => void;
}

/** 入力中の文字列をそのまま持つ（空にしてから打ち直せる）。有効な枚数でなければ null */
export function parseCount(raw: string): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw);
  return n >= 1 && n <= MAX_COUNT ? n : null;
}

function CountInput({ label, value, onChange }: { label: string; value: string; onChange: (raw: string) => void }) {
  return (
    <input
      aria-label={label}
      type="number"
      min={1}
      max={MAX_COUNT}
      value={value}
      aria-invalid={parseCount(value) === null}
      onChange={(e) => onChange(e.target.value)}
      style={{ width: '3.5em' }}
    />
  );
}

/** ターンとフェイズの表示、WS の定型処理（ドロー・ダメージ・レベルアップなど）のボタン */
export function ProcedureControls({ seat, game, onAction }: Props) {
  const me = game.players[seat];
  const { turn } = game;
  const myTurn = turn.active === seat;
  const [payRaw, setPayRaw] = useState('1');
  const [damageRaw, setDamageRaw] = useState('1');
  const payCount = parseCount(payRaw);
  const damageCount = parseCount(damageRaw);
  const [clockId, setClockId] = useState('');
  const [mulliganIds, setMulliganIds] = useState<string[]>([]);
  const hand = visibleCards(me.piles.hand);
  const clock = visibleCards(me.piles.clock);
  const selectedMulligan = mulliganIds.filter((id) => hand.some((c) => c.instanceId === id));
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
          <legend>準備（シャッフル → 5 枚ドロー → マリガン。両者のマリガンが済むとゲーム開始）</legend>
          <button type="button" onClick={() => onAction({ type: 'shuffleDeck', seat })}>山札をシャッフル</button>
          <button type="button" onClick={() => onAction({ type: 'draw', seat, count: 5 })}>5 枚ドロー</button>{' '}
          {!game.mulliganDone[seat] && hand.map((c) => (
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
          {game.mulliganDone[seat] ? (
            <span>マリガン済み</span>
          ) : (
            <button
              type="button"
              disabled={hand.length === 0}
              onClick={() => {
                onAction({ type: 'mulligan', seat, instanceIds: selectedMulligan });
                setMulliganIds([]);
              }}
            >
              {selectedMulligan.length > 0 ? `選んだ ${selectedMulligan.length} 枚でマリガン` : 'マリガンしない'}
            </button>
          )}
          <span style={{ marginLeft: 8 }}>
            {([0, 1] as const).map((s) => `P${s}: ${game.mulliganDone[s] ? '準備完了' : '準備中'}`).join(' / ')}
          </span>
        </fieldset>
      )}

      <fieldset>
        <legend>定型処理</legend>
        <button type="button" onClick={() => onAction({ type: 'draw', seat, count: 1 })}>1 枚ドロー</button>
        <button type="button" onClick={() => onAction({ type: 'shuffleDeck', seat })}>シャッフル</button>
        <button type="button" onClick={() => onAction({ type: 'triggerCheck', seat })}>トリガーチェック</button>{' '}
        <CountInput label="払うストックの枚数" value={payRaw} onChange={setPayRaw} />
        <button
          type="button"
          disabled={payCount === null || me.piles.stock.count < payCount}
          onClick={() => payCount !== null && onAction({ type: 'payStock', seat, count: payCount })}
        >
          ストックを払う
        </button>{' '}
        <CountInput label="受けるダメージ" value={damageRaw} onChange={setDamageRaw} />
        <button type="button" disabled={damageCount === null} onClick={() => damageCount !== null && onAction({ type: 'damage', seat, amount: damageCount })}>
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

      {needsLevelUp(clock) && (
        <fieldset role="alert" style={{ borderColor: 'crimson' }}>
          <legend>レベルアップ待ち（クロックの古い 7 枚から 1 枚を選ぶ）</legend>
          {levelUpCandidates(clock).map((c) => (
            <button key={c.instanceId} type="button" onClick={() => onAction({ type: 'levelUp', seat, instanceId: c.instanceId })}>
              {c.name}
            </button>
          ))}
        </fieldset>
      )}
    </div>
  );
}
