import { useState } from 'react';
import { ZONE_IDS, type Move, type Seat, type ZoneId, type ZoneRef } from '../../core/board';

interface Props {
  seat: Seat;
  onMove: (move: Move) => void;
}

function RefInput({ label, value, onChange }: { label: string; value: ZoneRef; onChange: (r: ZoneRef) => void }) {
  return (
    <fieldset style={{ display: 'inline-block' }}>
      <legend>{label}</legend>
      <select aria-label={`${label}ゾーン`} value={value.zone} onChange={(e) => onChange({ ...value, zone: e.target.value as ZoneId })}>
        {ZONE_IDS.map((z) => (
          <option key={z} value={z}>
            {z}
          </option>
        ))}
      </select>
      <input
        aria-label={`${label}位置`}
        type="number"
        min={0}
        value={value.index}
        onChange={(e) => onChange({ ...value, index: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
        style={{ width: '4em' }}
      />
    </fieldset>
  );
}

/** 旧実装の「全ゾーン×全ゾーン」の 64 個のボタンを置き換える移動フォーム */
export function MoveControls({ seat, onMove }: Props) {
  const [from, setFrom] = useState<ZoneRef>({ zone: 'deck', index: 0 });
  const [to, setTo] = useState<ZoneRef>({ zone: 'hand', index: 0 });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onMove({ seat, from, to });
      }}
    >
      <RefInput label="移動元" value={from} onChange={setFrom} />
      →
      <RefInput label="移動先" value={to} onChange={setTo} />
      <button type="submit">移動</button>
    </form>
  );
}
