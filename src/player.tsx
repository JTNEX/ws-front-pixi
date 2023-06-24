
import { Sprite, } from '@pixi/react';

import React, { useEffect } from 'react';
interface Props {
    stage: string[];
    waitingRoom: string[];
    deck: string[];
    hands: string[];
    level: string[];
    stock: string[];
    clock: string[];
    f: any;
}
export const Player = (props: Props) => {
    const { stage } = props;
    const { waitingRoom } = props;
    const { deck } = props;
    const { hands } = props;
    const { level } = props;
    const { stock } = props;
    const { clock } = props;
    return (

        <>


            {/*  舞台 */}
            <Sprite
                image={stage[0]}
                scale={{ x: 0.25, y: 0.25 }}
                x={188}
                y={140}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            <Sprite
                image={stage[1]}
                scale={{ x: 0.25, y: 0.25 }}
                x={380}
                y={140}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            <Sprite
                image={stage[2]}
                scale={{ x: 0.25, y: 0.25 }}
                x={572}
                y={140}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            <Sprite
                image={stage[3]}
                scale={{ x: 0.25, y: 0.25 }}
                x={277}
                y={290}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            <Sprite
                image={stage[4]}
                scale={{ x: 0.25, y: 0.25 }}
                x={480}
                y={290}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            {/* 控室 */}
            <Sprite
                image={waitingRoom.at(-1)}
                scale={{ x: 0.25, y: 0.25 }}
                x={730}
                y={290}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            {/* 山札 */}
            <Sprite
                image={deck.at(-1)}
                scale={{ x: 0.25, y: 0.25 }}
                x={730}
                y={140}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            {/* 手札 */}
            {
                hands.map((hand, index) => {
                    return (<Sprite
                        image={hand}
                        scale={{ x: 0.25, y: 0.25 }}
                        x={200 + index * 100}
                        y={500}
                        anchor={{ x: 0.5, y: 0.5 }}
                    />)
                })
            }
            {/* 思い出 */}
            <Sprite
                image={stage[0]}
                scale={{ x: 0.25, y: 0.25 }}
                x={31}
                y={140}
                rotation={Math.PI / 2}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            {/* クライマックス */}
            <Sprite
                image={stage[0]}
                scale={{ x: 0.25, y: 0.25 }}
                x={109}
                y={274}
                rotation={Math.PI / 2}
                anchor={{ x: 0.5, y: 0.5 }}
            />

            {/* ストック */}
            {
                stock.map((stock, index) => {
                    return (
                        <Sprite
                            image={stock}
                            scale={{ x: 0.25, y: 0.25 }}
                            x={31}
                            y={390 + 10 * index}
                            rotation={Math.PI / 2}
                            anchor={{ x: 0.5, y: 0.5 }}
                        />)
                })
            }
            {/* レべル */}
            {
                level.map((level, index) => {
                    return (<Sprite
                        image={level}
                        scale={{ x: 0.25, y: 0.25 }}
                        x={900}
                        y={520 - 30 * index}
                        rotation={Math.PI + (Math.PI / 2)}
                        anchor={{ x: 0.5, y: 0.5 }}
                    />)
                })
            }
            {/* クロック */}
            {
                clock.map((clock, index) => {
                    return (<Sprite
                        image={clock}
                        scale={{ x: 0.25, y: 0.25 }}
                        x={1000 + 20 * index}
                        y={500}
                        anchor={{ x: 0.5, y: 0.5 }}
                    />)
                })
            }







        </>

    );
};