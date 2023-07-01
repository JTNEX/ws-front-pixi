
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
                x={250}
                y={180}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            <Sprite
                image={stage[1]}
                scale={{ x: 0.25, y: 0.25 }}
                x={375}
                y={180}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            <Sprite
                image={stage[2]}
                scale={{ x: 0.25, y: 0.25 }}
                x={500}
                y={180}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            <Sprite
                image={stage[3]}
                scale={{ x: 0.25, y: 0.25 }}
                x={312}
                y={320}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            <Sprite
                image={stage[4]}
                scale={{ x: 0.25, y: 0.25 }}
                x={440}
                y={320}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            {/* 控室 */}
            <Sprite
                image={waitingRoom.at(-1)}
                scale={{ x: 0.25, y: 0.25 }}
                x={631}
                y={320}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            {/* 山札 */}
            <Sprite
                image={deck.at(-1)}
                scale={{ x: 0.25, y: 0.25 }}
                x={631}
                y={180}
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
                x={80}
                y={185}
                rotation={Math.PI / 2}
                anchor={{ x: 0.5, y: 0.5 }}
            />
            {/* クライマックス */}
            <Sprite
                image={stage[0]}
                scale={{ x: 0.25, y: 0.25 }}
                x={125}
                y={295}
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
                            x={-30}
                            y={310 + 10 * index}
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
                        x={842}
                        y={455 - 30 * index}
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
                        x={970 + 20 * index}
                        y={415}
                        anchor={{ x: 0.5, y: 0.5 }}
                    />)
                })
            }







        </>

    );
};