import { Text } from '@pixi/react';
import { PILE_ZONES, type Orientation, type PileZone } from '../../core/board';
import type { Card } from '../../core/card';
import type { PileView, PlayerView } from '../../core/view';
import { CardSprite } from './CardSprite';
import { CLIMAX_POSITION, PILE_LAYOUT, STAGE_SLOT_POSITIONS } from './layout';
import { pileSlots } from './pileSlots';
import { countStyle } from './textStyles';

/** スタンドは縦、レストは横（90°）、リバースは逆さ（180°） */
const ORIENTATION_ROTATION: Record<Orientation, number> = { stand: 0, rest: Math.PI / 2, reverse: Math.PI };

interface Props {
  /** この席から見えるビュー。中身が null のゾーンは裏向きで、枚数ぶん描く */
  board: PlayerView;
  /** 相手側エリアは π 回転して置かれるので、文字だけ戻す */
  upsideDown: boolean;
  onHover: (card: Card) => void;
}

export function PlayerArea({ board, upsideDown, onHover }: Props) {
  const textRotation = upsideDown ? Math.PI : 0;
  return (
    <>
      {STAGE_SLOT_POSITIONS.map((p, i) => {
        const sc = board.stage[i] ?? null;
        return (
          <CardSprite
            key={sc?.card.instanceId ?? `stage-${i}`}
            card={sc?.card ?? null}
            x={p.x}
            y={p.y}
            rotation={ORIENTATION_ROTATION[sc?.orientation ?? 'stand']}
            onHover={onHover}
          />
        );
      })}
      {board.climax && (
        <CardSprite key={board.climax.instanceId} card={board.climax} x={CLIMAX_POSITION.x} y={CLIMAX_POSITION.y} rotation={CLIMAX_POSITION.rotation} onHover={onHover} />
      )}
      {PILE_ZONES.map((zone) => (
        <PileSprites key={zone} zone={zone} pile={board.piles[zone]} textRotation={textRotation} onHover={onHover} />
      ))}
    </>
  );
}

function PileSprites({
  zone,
  pile,
  textRotation,
  onHover,
}: {
  zone: PileZone;
  pile: PileView;
  textRotation: number;
  onHover: (card: Card) => void;
}) {
  const l = PILE_LAYOUT[zone];
  // fan 表示で空のゾーンは枠を描かない（旧表示と同じ）。top 表示は空き枠を描く
  const slots = pileSlots(zone, pile, l).filter((s) => s.card !== null || l.display === 'top');
  return (
    <>
      {slots.map((s, i) => (
        <CardSprite
          key={s.key}
          card={s.card === 'hidden' ? null : s.card}
          faceDown={s.card === 'hidden'}
          x={l.x + l.dx * i}
          y={l.y + l.dy * i}
          rotation={l.rotation}
          onHover={onHover}
        />
      ))}
      {l.showCount && pile.count > 0 && <Text text={String(pile.count)} x={l.x} y={l.y} anchor={0.5} rotation={textRotation} style={countStyle} />}
    </>
  );
}
