
import { Stage, Sprite, Container, } from '@pixi/react';
import React from 'react';
import { Player } from './player';
import { isPropertySignature } from 'typescript';
import { Detail } from './detail';
import { Card } from './card';
import { Log } from './log';
import { type } from 'os';
import { useEffect, useState } from 'react';
import { Deck } from '@mui/icons-material';
interface arops {
    stage: Card[];
    waitingRoom: Card[];
    deck: Card[];
    hands: Card[];
    level: Card[];
    stock: Card[];
    clock: Card[];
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
interface sendMMMM {
    type: string;
    content: {
        prev: string;
        next: string;
        prev_num: number;
        next_num: number;
    }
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
interface Method {
    type: string;
    content: Move;

}
interface Move {
    prev: string;
    next: string;
    prev_num: number;
    next_num: number;
}

export const Field = (props: any) => {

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
        '',
    )
    const { type } = props;
    const sessionId = "test";
    const test = {
        stage: [card, card, card, card, card],
        waitingRoom: [card, card, card, card, card],
        deck: [card, card, card, card, card],
        hands: [card, card, card, card, card],
        level: [card, card, card],
        stock: [card, card, card],
        clock: [card, card, card],
        climax: card.imageURL,
    }

    const opponentTest = {
        stage: [card, card, card, card, card],
        waitingRoom: [card, card, card, card, card],
        deck: [card, card, card, card, card],
        hands: [card, card, card, card, card],
        level: [card, card, card],
        stock: [card, card, card],
        clock: [card, card, card],
        climax: card.imageURL,
    }

    const logs: string[] = ["testです", "もう一個テストです", "さらにもう一つ"];

    const [field, setLogo] = React.useState(test);
    const [opponentField, setOpponentField] = React.useState(opponentTest);
    useEffect(() => {
        switch (type) {
            case "move":
                const move = props.content;
                const prev = move.prev;
                const next = move.next;
                const prev_num = move.prev_num;
                const next_num = move.next_num;
                let tmp: Card[] = [];

                switch (prev) {//二次元配列で素直に持つべきなのかもしれない
                    case "stage":
                        tmp = field.stage.splice(prev_num, 1);//二次元配列にしたらいいんじゃないかな!
                        break;
                    case "waitingRoom":
                        tmp = field.waitingRoom.splice(prev_num, 1);
                        break;
                    case "deck":
                        tmp = field.deck.splice(prev_num, 1);
                        break;
                    case "hands":
                        tmp = field.hands.splice(prev_num, 1);
                        break;
                    case "level":
                        tmp = field.level.splice(prev_num, 1);
                        break;
                    case "stock":
                        tmp = field.stock.splice(prev_num, 1);
                        break;
                    case "clock":
                        tmp = field.clock.splice(prev_num, 1);
                        break;
                    case "public":
                        tmp = field.deck.splice(prev_num, 1);
                        break;

                }
                switch (next) {
                    case "stage":
                        field.stage.splice(next_num, 1, ...tmp);
                        break;
                    case "waitingRoom":
                        field.waitingRoom.splice(next_num, 0, ...tmp);
                        break;
                    case "deck":
                        field.deck.splice(next_num, 0, ...tmp);
                        break;
                    case "hands":
                        field.hands.splice(next_num, 0, ...tmp);
                        break;
                    case "level":
                        field.level.splice(next_num, 0, ...tmp);
                        break;
                    case "stock":
                        field.stock.splice(next_num, 0, ...tmp);
                        break;
                    case "clock":
                        field.clock.splice(next_num, 0, ...tmp);
                        break;
                    case "public":
                        field.deck.splice(next_num, 0, ...tmp);
                        break;

                }
                break;
            case "init":
                console.log("init");
                console.log(props.content);
                console.log(props.content.deck);
                field.stage = props.content.stage;
                field.waitingRoom = props.content.waitingRoom;
                field.deck = props.content.deck;
                field.hands = props.content.hands;
                field.level = props.content.level;
                field.stock = props.content.stock;
                field.clock = props.content.clock;
                break;
            //あとで敵フィールドもやってください
        }

    }, [props.content]);
    const [detail, setDetail] = React.useState("/images/empty.png");
    return (
        <div>
            <Stage width={1600} height={900} >
                <Sprite
                    scale={{ x: 1600 / 1728, y: 900 / 1117 }}
                    image="/images/background.png"
                    anchor={{ x: 0, y: 0 }}
                />

                <Container x={400} y={330}>
                    <Player player={1} climax={field.climax} stage={field.stage} waitingRoom={field.waitingRoom} deck={field.deck} hands={field.hands} level={field.level} stock={field.stock} clock={field.clock} f={setDetail} />
                </Container>
                <Container x={1150} y={550} rotation={Math.PI}>
                    <Player climax={opponentField.climax} stage={opponentField.stage} waitingRoom={opponentField.waitingRoom} deck={opponentField.deck} hands={opponentField.hands} level={opponentField.level} stock={opponentField.stock} clock={opponentField.clock} player={2} f={setDetail} />
                </Container>
                <Container x={0} y={0}>
                    <Detail card={card} detail={detail} />
                </Container>
                {/*スクロール*/}
                <Container x={1440} y={400}>
                    <Log logs={logs} />
                </Container>
            </Stage>

        </div >
    );
};
