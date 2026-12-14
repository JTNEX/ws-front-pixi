import { Container, Sprite, Stage } from '@pixi/react';
import { useState } from 'react';
import type { Seat } from '../../core/board';
import type { Card } from '../../core/card';
import { IMAGES } from './assets';
import { CardDetail } from './CardDetail';
import { BACKGROUND_SCALE, OPPONENT_ORIGIN, SELF_ORIGIN, STAGE_SIZE } from './layout';
import { PlayerArea } from './PlayerArea';
import type { PlayerView } from '../../core/view';

interface Props {
  /** サーバから届いた席ごとのビュー。何を裏向きにするかはサーバが決めている */
  board: Readonly<Record<Seat, PlayerView>>;
  /** 手前に表示する席。観戦者は 0。 */
  viewpoint: Seat;
}

/** 純粋な描画コンポーネント。状態は board だけで、通信やロジックは知らない。 */
export function BoardStage({ board, viewpoint }: Props) {
  const [hovered, setHovered] = useState<Card | null>(null);
  const opponent: Seat = viewpoint === 0 ? 1 : 0;
  return (
    <Stage width={STAGE_SIZE.width} height={STAGE_SIZE.height}>
      <Sprite image={IMAGES.background} scale={BACKGROUND_SCALE} />
      <Container x={SELF_ORIGIN.x} y={SELF_ORIGIN.y}>
        <PlayerArea board={board[viewpoint]} upsideDown={false} onHover={setHovered} />
      </Container>
      <Container x={OPPONENT_ORIGIN.x} y={OPPONENT_ORIGIN.y} rotation={Math.PI}>
        <PlayerArea board={board[opponent]} upsideDown onHover={setHovered} />
      </Container>
      <CardDetail card={hovered} />
    </Stage>
  );
}
