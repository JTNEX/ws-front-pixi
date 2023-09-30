import React from 'react';
import './App.css';
import { Field } from './field';
import { useParams } from 'react-router-dom';
import { Card } from './card';
interface content {
    stage?: Card[];
    waitingRoom?: Card[];
    deck?: Card[];
    hands?: Card[];
    level?: Card[];
    stock?: Card[];
    clock?: Card[];
    climax?: Card;
    prev?: string;
    next?: string;
    prev_num?: number;
    next_num?: number;
    session?: string;
    user?: string;
    sessionId?: string;
    userId?: string;



}
interface Message {
    type: string;
    content: content;
}
function Game() {
    const [message, setMessage] = React.useState<Message>()
    const socketRef = React.useRef<WebSocket>()
    const { roomId } = useParams();
    console.log(roomId);
    // #0.WebSocket関連の処理は副作用なので、useEffect内で実装
    React.useEffect(() => {
        //第二引数に空配列を指定しているため初回レンダー時のみ引かれる
        //ここでセッション番号とユーザー番号を送信
        //セッションとユーザー番号から盤面情報を確定させる
        //試合開始時にどのようにするかをちょっと考えないといけない
        const session = { sessionId: roomId };
        const user = "test";
        //ここでaxios.getでクエリパラメータでセッションとユーザー番号を送信して盤面情報を受け取る

        // #1.WebSocketオブジェクトを生成しサーバとの接続を開始
        const websocket = new WebSocket('wss://api.ws-simu.top')

        socketRef.current = websocket
        websocket.onopen = () => {
            socketRef.current?.send('{"type":"init","content":{"session":{"sessionId":"' + roomId + '"}}}')
        }


        // #2.メッセージ受信時のイベントハンドラを設定
        const onMessage = (event: MessageEvent<string>) => {
            setMessage(JSON.parse(event.data))
        }
        websocket.addEventListener('message', onMessage)

        // #3.useEffectのクリーンアップの中で、WebSocketのクローズ処理を実行
        return () => {
            websocket.send('{"type":"leave","content":{"session":"' + session + '","user":"' + user + '"}}')
            websocket.close()
            websocket.removeEventListener('message', onMessage)
        }
    }, [])


    const fieldNameArray: string[] = ["waitingRoom", "deck", "hands", "stage", "level", "stock", "clock", "public"]
    const fieldNameArray2: string[] = ["waitingRoom", "deck", "hands", "stage", "level", "stock", "clock", "public"]


    return (
        <div className="App">
            <div>最後に受信したメッセージ: {JSON.stringify(message)}</div>

            <Field type={message ? message.type : "test"} content={message ? message.content : {}} />
            <button type="button"
                onClick={() => {
                    // #4.WebSocketでメッセージを送信する場合は、イベントハンドラ内でsendメソッドを実行
                    socketRef.current?.send('{"type":"init","content":{"session":{"sessionId":"' + roomId + '"}}}')

                }}>test</button>
            {fieldNameArray2.map((prevArea) => {
                return fieldNameArray.map((nextArea) => {

                    return <button
                        type="button"
                        onClick={() => {
                            // #4.WebSocketでメッセージを送信する場合は、イベントハンドラ内でsendメソッドを実行
                            socketRef.current?.send(`{"type":"move","content":{"session":{"sessionId":"${roomId}"},"prev":` + `"` + prevArea + `"` + `,"next":` + `"` + nextArea + `"` + `,"prev_num":1,"next_num":1}}`)
                            console.log(`{"type":"move","content":{"prev":` + `"` + prevArea + `"` + `,"next":` + `"` + nextArea + `"` + `,"prev_num":1,"next_num":1}}`)
                        }}
                    >
                        {prevArea}→{nextArea}
                    </button>
                })


            })}

        </div>
    );
}

export default Game;
