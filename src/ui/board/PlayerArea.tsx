import { Text } from '@pixi/react';
import { PILE_ZONES, type PlayerBoard } from '../../core/board';
import type { Card } from '../../core/card';
import { CardSprite } from './CardSprite';
import { CLIMAX_POSITION, PILE_LAYOUT, STAGE_SLOT_POSITIONS } from './layout';
import { countStyle } from './textStyles';

interface Props {
  board: PlayerBoard;
  /** 自分の席なら true。false のとき hiddenFromOpponent なゾーンは裏向きにする。 */
  isOwner: boolean;
  /** 相手側エリアは π 回転して置かれるので、文字だけ戻す */
  upsideDown: boolean;
  onHover: (card: Card) => void;
}

export function PlayerArea({ board, isOwner, upsideDown, onHover }: Props) {
  const textRotation = upsideDown ? Math.PI : 0;
  return (
    <>
      {STAGE_SLOT_POSITIONS.map((p, i) => (
        <CardSprite key={`stage-${i}`} card={board.stage[i] ?? null} x={p.x} y={p.y} onHover={onHover} />
      ))}
      {board.climax && (
        <CardSprite card={board.climax} x={CLIMAX_POSITION.x} y={CLIMAX_POSITION.y} rotation={CLIMAX_POSITION.rotation} onHover={onHover} />
      )}
      {PILE_ZONES.map((zone) => {
        const layout = PILE_LAYOUT[zone];
        const cards = board.piles[zone];
        const faceDown = layout.faceDown || (layout.hiddenFromOpponent && !isOwner);
        const shown: readonly (Card | null)[] = layout.display === 'top' ? [cards[0] ?? null] : cards; // index 0 が一番上
        return (
          <PileView key={zone} zone={zone} cards={shown} total={cards.length} faceDown={faceDown} textRotation={textRotation} onHover={onHover} />
        );
      })}
    </>
  );
}

function PileView({
  zone,
  cards,
  total,
  faceDown,
  textRotation,
  onHover,
}: {
  zone: (typeof PILE_ZONES)[number];
  cards: readonly (Card | null)[];
  total: number;
  faceDown: boolean;
  textRotation: number;
  onHover: (card: Card) => void;
}) {
  const l = PILE_LAYOUT[zone];
  return (
    <>
      {cards.map((card, i) => (
        <CardSprite
          key={card?.instanceId ?? `${zone}-empty`}
          card={card}
          faceDown={faceDown}
          x={l.x + l.dx * i}
          y={l.y + l.dy * i}
          rotation={l.rotation}
          onHover={onHover}
        />
      ))}
      {l.showCount && total > 0 && <Text text={String(total)} x={l.x} y={l.y} anchor={0.5} rotation={textRotation} style={countStyle} />}
    </>
  );
}
