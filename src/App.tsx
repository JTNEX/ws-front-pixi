import React from 'react';
import logo from './logo.svg';
import './App.css';
import { Field } from './field';
import { wait } from '@testing-library/user-event/dist/utils';
interface sendMMMM {
  type: string;
  content: {
    prev: string;
    next: string;
    prev_num: number;
    next_num: number;
  }
}
function App() {
  const [message, setMessage] = React.useState<sendMMMM>()
  const socketRef = React.useRef<WebSocket>()

  // #0.WebSocket関連の処理は副作用なので、useEffect内で実装
  React.useEffect(() => {
    // #1.WebSocketオブジェクトを生成しサーバとの接続を開始
    const websocket = new WebSocket('ws://157.7.114.58:8082')
    socketRef.current = websocket

    // #2.メッセージ受信時のイベントハンドラを設定
    const onMessage = (event: MessageEvent<string>) => {

      setMessage(JSON.parse(event.data))
    }
    websocket.addEventListener('message', onMessage)

    // #3.useEffectのクリーンアップの中で、WebSocketのクローズ処理を実行
    return () => {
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
      {fieldNameArray2.map((atatat2) => {
        return fieldNameArray.map((atatat) => {

          return <button
            type="button"
            onClick={() => {
              // #4.WebSocketでメッセージを送信する場合は、イベントハンドラ内でsendメソッドを実行
              socketRef.current?.send(`{"type":"move","content":{"prev":` + `"` + atatat2 + `"` + `,"next":` + `"` + atatat + `"` + `,"prev_num":1,"next_num":1}}`)
              console.log(`{"type":"move","content":{"prev":` + `"` + atatat2 + `"` + `,"next":` + `"` + atatat + `"` + `,"prev_num":1,"next_num":1}}`)
            }}
          >
            {atatat2}→{atatat}
          </button>
        })

      })}

    </div>
  );
}

export default App;
