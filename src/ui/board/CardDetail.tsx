import { Sprite, Text } from '@pixi/react';
import type { Card } from '../../core/card';
import { IMAGES } from './assets';
import { DETAIL_POSITION } from './layout';
import { detailStyle } from './textStyles';

export function CardDetail({ card }: { card: Card | null }) {
  const { x, y } = DETAIL_POSITION;
  return (
    <>
      <Sprite image={card?.imageURL ?? IMAGES.empty} scale={0.5} x={x} y={y} anchor={0.5} />
      {card && (
        <>
          <Text text={card.name} anchor={0.5} x={x} y={y + 160} style={detailStyle} />
          <Text text={`${card.level}/${card.cost}/${card.power}/${card.soul}`} anchor={0.5} x={x} y={y + 200} style={detailStyle} />
          <Text text={card.text} anchor={[0.5, 0]} x={x} y={y + 230} style={detailStyle} />
        </>
      )}
    </>
  );
}
