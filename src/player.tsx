
import { Sprite, Text, } from '@pixi/react';
import * as PIXI from 'pixi.js';
import React, { useEffect } from 'react';
import { Card } from './card';
interface Props {
    stage: Card[];
    waitingRoom: Card[];
    deck: Card[];
    hands: Card[];
    level: any[];
    stock: any[];
    clock: any[];
    climax: any;
    f: any;
    player: number;
}
export const Player = (props: Props) => {
    const { stage } = props;
    const { waitingRoom } = props;
    const { deck } = props;
    const { hands } = props;
    const { level } = props;
    const { stock } = props;
    const { clock } = props;
    const { climax } = props;
    const { f } = props;
    const { player } = props
    console.log("player");
    console.log(props);
    console.log(deck[0].imageURL);
    return (

        <>


            {/*  舞台 */}
            <Sprite
                image={stage[0]?.imageURL ?? "images/empty.png"}
                scale={{ x: 0.25, y: 0.25 }}
                x={250}
                y={180}
                anchor={{ x: 0.5, y: 0.5 }}
                interactive={true}
                onmouseover={() => {
                    f(stage[0]?.imageURL ?? "images/empty.png");
                }}
            />


            <Sprite
                image={stage[1]?.imageURL ?? "images/empty.png"}
                scale={{ x: 0.25, y: 0.25 }}
                x={375}
                y={180}
                anchor={{ x: 0.5, y: 0.5 }}
                interactive={true}
                onmouseover={() => {
                    f(stage[1]?.imageURL ?? "images/empty.png");
                }}
            />

            <Sprite
                image={stage[2]?.imageURL ?? "images/empty.png"}
                scale={{ x: 0.25, y: 0.25 }}
                x={500}
                y={180}
                anchor={{ x: 0.5, y: 0.5 }}
                interactive={true}
                onmouseover={() => {
                    f(stage[2]?.imageURL ?? "images/empty.png");
                }}

            />
            <Sprite
                image={stage[3]?.imageURL ?? "images/empty.png"}
                scale={{ x: 0.25, y: 0.25 }}
                x={312}
                y={320}
                anchor={{ x: 0.5, y: 0.5 }}
                interactive={true}
                onmouseover={() => {
                    f(stage[3]?.imageURL ?? "images/empty.png");
                }}

            />
            <Sprite
                image={stage[4]?.imageURL ?? "images/empty.png"}
                scale={{ x: 0.25, y: 0.25 }}
                x={440}
                y={320}
                anchor={{ x: 0.5, y: 0.5 }}
                interactive={true}
                onmouseover={() => {
                    f(stage[4]?.imageURL ?? "images/empty.png");
                }}

            />
            {/* 控室 クライマックスの判定を後で書きましょう*/}
            <Sprite
                image={waitingRoom.at(-1)?.imageURL ?? "images/empty.png"}
                scale={{ x: 0.25, y: 0.25 }}
                x={631}
                y={320}
                anchor={{ x: 0.5, y: 0.5 }}
            />

            {/* <Text
                text={waitingRoom.length.toString() + "(" + waitingRoom.length.toString() + ")"}
                x={585}
                y={320}
                rotation={player === 1 ? 0 : Math.PI}
                style={
                    new PIXI.TextStyle({
                        align: 'center',
                        fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
                        fontSize: 50,
                        fontWeight: '400',
                        fill: ['#ffffff'], // gradient
                        stroke: '#000000',
                        strokeThickness: 5,


                    })
                }


            /> */}

            {/* 山札 */}
            <Sprite
                image={deck.at(0) ? "/images/back.png" : "/images/empty.png"}
                scale={{ x: 0.25, y: 0.25 }}
                x={631}
                y={180}
                anchor={{ x: 0.5, y: 0.5 }}

            />
            <Text
                text={deck.length.toString()}
                x={615}
                y={180}

                pivot={{ x: 0.5, y: 0.5 }}
                rotation={player === 1 ? 0 : Math.PI}
                style={
                    new PIXI.TextStyle({
                        align: 'center',
                        fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
                        fontSize: 50,
                        fontWeight: '400',
                        fill: ['#ffffff'], // gradient
                        stroke: '#000000',
                        strokeThickness: 5,
                        letterSpacing: 20,


                    })
                }


            />
            {/* 手札 */}
            {/* {
                hands.map((hand, index) => {
                    return (<Sprite
                        image={player === 1 ? hand : "/images/back.png"}
                        scale={{ x: 0.25, y: 0.25 }}
                        x={200 + index * 100}
                        y={500}
                        anchor={{ x: 0.5, y: 0.5 }}
                        interactive={true}
                        onmouseover={() => {
                            f(hand?.imageURL);
                        }}

                    />)
                })
            } */}
            {/* <Text
                text={hands.length.toString()}
                x={200}
                y={500}

                pivot={{ x: 0.5, y: 0.5 }}
                rotation={player === 1 ? 0 : Math.PI}
                style={
                    new PIXI.TextStyle({
                        align: 'center',
                        fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
                        fontSize: 50,
                        fontWeight: '400',
                        fill: ['#ffffff'], // gradient
                        stroke: '#000000',
                        strokeThickness: 5,
                        letterSpacing: 20,


                    })
                }


            /> */}

            {/* 思い出 */}
            {/* <Sprite
                image={stage[0]?.imageURL}
                scale={{ x: 0.25, y: 0.25 }}
                x={80}
                y={185}
                rotation={Math.PI / 2}
                anchor={{ x: 0.5, y: 0.5 }}
            /> */}
            {/* クライマックス */}
            {/* <Sprite
                image={climax}
                scale={{ x: 0.25, y: 0.25 }}
                x={125}
                y={295}
                rotation={Math.PI / 2}
                anchor={{ x: 0.5, y: 0.5 }}
                onmouseover={() => {
                    f(climax);
                }}
            /> */}

            {/* ストック */}
            {/* {
                stock.map((stock, index) => {
                    return (
                        <Sprite
                            image={"/images/back.png"}
                            scale={{ x: 0.25, y: 0.25 }}
                            x={-30}
                            y={310 + 10 * index}
                            rotation={Math.PI / 2}
                            anchor={{ x: 0.5, y: 0.5 }}
                        />)
                })
            } */}
            {/* <Text
                text={stock.length.toString()}
                x={-45}
                y={290 + 10 * stock.length}
                rotation={player === 1 ? 0 : Math.PI}
                style={
                    new PIXI.TextStyle({
                        align: 'center',
                        fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
                        fontSize: 50,
                        fontWeight: '400',
                        fill: ['#ffffff'], // gradient
                        stroke: '#000000',
                        strokeThickness: 5,
                        letterSpacing: 20,


                    })
                }


            /> */}
            {/* レべル */}
            {/* {
                level.map((level, index) => {
                    return (<Sprite
                        image={level?.imageURL}
                        scale={{ x: 0.25, y: 0.25 }}
                        x={842}
                        y={455 - 30 * index}
                        rotation={Math.PI + (Math.PI / 2)}
                        anchor={{ x: 0.5, y: 0.5 }}
                        interactive={true}
                        onmouseover={() => {
                            f(level?.imageURL);
                        }}

                    />)
                })
            } */}
            {/* <Text
                text={level.length.toString()}
                x={825}
                y={455 - 30 * level.length}
                rotation={player === 1 ? 0 : Math.PI}
                style={
                    new PIXI.TextStyle({
                        align: 'center',
                        fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
                        fontSize: 50,
                        fontWeight: '400',
                        fill: ['#ffffff'], // gradient
                        stroke: '#000000',
                        strokeThickness: 5,
                        letterSpacing: 20,


                    })
                }


            /> */}
            {/* クロック */}
            {/* {
                clock.map((clock, index) => {
                    return (<Sprite
                        image={clock?.imageURL}
                        scale={{ x: 0.25, y: 0.25 }}
                        x={970 + 20 * index}
                        y={415}
                        anchor={{ x: 0.5, y: 0.5 }}
                        onmouseover={() => {
                            f(level);
                        }}
                    />)
                })
            } */}
            {/* <Text
                text={clock.length.toString()}
                x={945 + 20 * clock.length}
                y={380}
                rotation={player === 1 ? 0 : Math.PI}
                style={
                    new PIXI.TextStyle({
                        align: 'center',
                        fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
                        fontSize: 50,
                        fontWeight: '400',
                        fill: ['#ffffff'], // gradient
                        stroke: '#000000',
                        strokeThickness: 5,
                        letterSpacing: 20,


                    })
                }


            /> */}







        </>

    );
};