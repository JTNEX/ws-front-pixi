import { Sprite, Text } from '@pixi/react';
import type { Card } from '../../core/card';
import { IMAGES } from './assets';
import { DETAIL_POSITION } from './layout';
import { detailStyle } from './textStyles';
import { useTexture } from './useTexture';

export function CardDetail({ card }: { card: Card | null }) {
  const { x, y } = DETAIL_POSITION;
  const texture = useTexture(card?.imageURL ?? IMAGES.empty, IMAGES.empty);
  return (
    <>
      {texture && <Sprite texture={texture} scale={0.5} x={x} y={y} anchor={0.5} />}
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
