import { Sprite } from '@pixi/react';
import type { Card } from '../../core/card';
import { IMAGES } from './assets';
import { CARD_SCALE } from './layout';
import { useTexture } from './useTexture';

interface Props {
  card: Card | null;
  faceDown?: boolean;
  x: number;
  y: number;
  rotation?: number;
  onHover?: (card: Card) => void;
}

export function CardSprite({ card, faceDown = false, x, y, rotation = 0, onHover }: Props) {
  const image = !card ? IMAGES.empty : faceDown ? IMAGES.back : card.imageURL;
  const hoverable = card !== null && !faceDown && onHover !== undefined;
  const texture = useTexture(image, IMAGES.empty);
  if (!texture) return null;
  return (
    <Sprite
      texture={texture}
      scale={CARD_SCALE}
      x={x}
      y={y}
      rotation={rotation}
      anchor={0.5}
      eventMode={hoverable ? 'static' : 'none'}
      pointerover={hoverable ? () => onHover(card) : undefined}
    />
  );
}
