import { BlurFilter } from 'pixi.js';
import { Stage, Container, Sprite, Text } from '@pixi/react';
import { useMemo } from 'react';
import { logDOM } from '@testing-library/react';
import React from 'react';
import * as PIXI from 'pixi.js';
interface Props {
    logs: string[];
}
export const Log = (props: Props) => {


    const { logs } = props;
    return (
        <>
            {
                logs.map((log, index) => {
                    return (
                        < Text
                            text={log}
                            anchor={0.5}
                            x={0}
                            y={0 + index * 30}


                            style={
                                new PIXI.TextStyle({
                                    align: 'center',
                                    fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
                                    fontSize: 30,
                                    fontWeight: '400',

                                })
                            }
                        />
                    )
                })
            }</>
    );
}