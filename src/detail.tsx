import { BlurFilter } from 'pixi.js';
import { Stage, Sprite, Text } from '@pixi/react';
import { useMemo } from 'react';
import React from 'react';
import { Card } from './card';
import * as PIXI from 'pixi.js';
interface Props {
    card: Card;
    detail: string;

}
export const Detail = (props: Props) => {
    const { card } = props;
    const { detail } = props;

    return (
        <>
            <Sprite
                image={detail}
                scale={{ x: 0.5, y: 0.5 }}
                x={168}
                y={390}

                anchor={{ x: 0.5, y: 0.5 }}
            />
            <Text
                text={card.name}
                anchor={0.5}
                x={168}
                y={550}
                style={
                    new PIXI.TextStyle({
                        align: 'center',
                        fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
                        fontSize: 30,
                        fontWeight: '400',

                    })
                }
            />
            <Text
                text={card.level + "/" + card.cost + "/" + card.power + "/" + card.soul}
                anchor={0.5}
                x={168}
                y={600}
                style={
                    new PIXI.TextStyle({
                        align: 'center',
                        fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
                        fontSize: 30,
                        fontWeight: '400',
                    })
                }
            />



            < Text
                text={card.text}
                anchor={0.5}
                x={168}
                y={650}
                width={280}

                style={
                    new PIXI.TextStyle({
                        align: 'center',
                        fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
                        fontSize: 30,
                        fontWeight: '400',

                    })
                }
            />

        </>
    );
};