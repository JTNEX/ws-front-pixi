import React from 'react';
import logo from './logo.svg';
import './App.css';
import { Field } from './field';

function App() {
  const [message, setMessage] = React.useState<string>()
  const socketRef = React.useRef<WebSocket>()

  // #0.WebSocket関連の処理は副作用なので、useEffect内で実装
  React.useEffect(() => {
    // #1.WebSocketオブジェクトを生成しサーバとの接続を開始
    const websocket = new WebSocket('wss://157.7.114.58:8082')
    socketRef.current = websocket

    // #2.メッセージ受信時のイベントハンドラを設定
    const onMessage = (event: MessageEvent<string>) => {
      setMessage(event.data)
    }
    websocket.addEventListener('message', onMessage)

    // #3.useEffectのクリーンアップの中で、WebSocketのクローズ処理を実行
    return () => {
      websocket.close()
      websocket.removeEventListener('message', onMessage)
    }
  }, [])


  return (
    <div className="App">
      <div>最後に受信したメッセージ: {message}</div>
      <button
        type="button"
        onClick={() => {
          // #4.WebSocketでメッセージを送信する場合は、イベントハンドラ内でsendメソッドを実行
          socketRef.current?.send(`{"test":"test"}`)
        }}
      >
        送信
      </button>
      <Field />


    </div>
  );
}

export default App;
