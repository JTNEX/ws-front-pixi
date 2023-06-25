
import { Stage, Sprite, Container, } from '@pixi/react';
import React from 'react';
import { Player } from './player';
import { isPropertySignature } from 'typescript';
import { Detail } from './detail';
import { Card } from './card';
import { Log } from './log';
import { type } from 'os';
import { useEffect, useState } from 'react';
interface arops {
    stage: string[];
    waitingRoom: string[];
    deck: string[];
    hands: string[];
    level: string[];
    stock: string[];
    clock: string[];
}
interface Game {
    turn: number;
    turnPlayer: number;
    phase: string;
    players: Player[];
    log: string[];
    cardDetail: Card;
}
interface Player {
    userId: number;
    deck: Card[];
    hand: Card[];
    stage: Card[];
    waitingRoom: Card[];
    clock: Card[];
    memory: Card[];
    stock: Card[];
    level: Card[];
    climax: Card;
    temporary: Card[];
}


interface Methodsender {
    type: string;
    content: {
        userId: string;
        sessionId: string;
        game: Game;
        method: string;
        args: string;
    }
}

export const Field = () => {
    const sessionId = "test";
    const test = {
        stage: ["/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png"],
        waitingRoom: ["/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png"],
        deck: ["/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png"],
        hands: ["/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png"],
        level: ["/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png"],
        stock: ["/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png"],
        clock: ["/images/gf_w33_p01.png", "/images/gf_w33_p01.png", "/images/gf_w33_p01.png"],

    }
    const test2 = {
        stage: ["/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png"],
        waitingRoom: ["/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png"],
        deck: ["/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png"],
        hands: ["/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png"],
        level: ["/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png"],
        stock: ["/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png"],
        clock: ["/images/20230623_cn01.png", "/images/20230623_cn01.png", "/images/20230623_cn01.png"],

    }
    const card = new Card(
        "なんかカード",
        2,
        4000,
        3,
        2,
        "Yellow",
        "/images/gf_w33_p01.png",
        "効果のテキストが入るよ",
        "gate",
        ["神"],
        "神が出るタイトル",
        "神って何ですか？",
        "Character",
        "GGS:AA",
        "なんかカード",
        true,
        []

    )
    const logs: string[] = ["testです", "もう一個テストです", "さらにもう一つ"];

    const [field, setLogo] = React.useState(test);


    return (
        <div>
            <Stage width={1600} height={900} >
                <Sprite
                    scale={{ x: 1600 / 2000, y: 900 / 1236 }}
                    image="/images/background.png"
                    anchor={{ x: 0, y: 0 }}
                />

                <Container x={400} y={330}>
                    <Player stage={field.stage} waitingRoom={field.waitingRoom} deck={field.deck} hands={field.hands} level={field.level} stock={field.stock} clock={field.clock} />
                </Container>
                <Container x={0} y={0}>
                    <Detail card={card} />
                </Container>
                {/*スクロール*/}
                <Container x={1400} y={400}>
                    <Log logs={logs} />
                </Container>
            </Stage>
            <button onClick={() => setLogo(test2)} >Bunny</button>
        </div>
    );
};
