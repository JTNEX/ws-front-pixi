# ws-front-pixi / ws-simu リアーキテクチャ計画

> 状態: ドラフト v1（Grilling 前）

## 1. 現状診断

### ベースライン（2026-12-11 計測）
- `CI=true npm run build` → **失敗**（未使用 import 等の lint 警告がエラー扱い）
- `npm test` → **失敗**（`App.test.tsx` が Router なしで描画し、CRA 雛形の "learn react" を探している。テスト 0 件）
- バックエンド `api.ws-simu.top` は消失済み（ws-simu/readme.md）。フロントは現状どこにも繋がらない。

### 結合の問題（どこが何を知りすぎているか）

| # | 場所 | 問題 |
|---|------|------|
| C1 | `game.tsx:47-92` | 画面コンポーネントが WebSocket を直接生成し、URL をハードコードし、JSON を **文字列連結** で組み立てている。プロトコル・通信・UI が一体。 |
| C2 | `field.tsx:107-188` | 盤面のドメインロジック（カード移動）が描画コンポーネントの `useEffect` 内にある。ゾーンごとに switch を手書き。 |
| C3 | `game.tsx:6-26` / `field.tsx:10-27` | メッセージ型 `content` が二重定義。型はすべて optional で、`init` と `move` が一つの型に混在。 |
| C4 | `room.tsx:6`, `roomtable.tsx:20`, `login.tsx:10`, `game.tsx:47` | API ベース URL が 4 箇所にハードコード。環境切替不可。 |
| C5 | `roomtable.tsx:103-110` | 表示コンポーネントが axios で入室 API を直接叩く。 |
| C6 | `player.tsx` | 座標を持った `<Sprite>` をコピペで列挙。レイアウト（データ）と描画（コード）が未分離。`f: any` でコールバック型なし。 |
| C7 | `card.ts` | 17 個の位置引数コンストラクタ、全フィールド optional。ワイヤ上の JSON と一致する保証なし。 |

### 正しさのバグ
| # | 場所 | バグ |
|---|------|------|
| B1 | `field.tsx:120-183` | state を `splice` / 代入で **破壊的変更**。`setState` を呼ばないので再描画されない。 |
| B2 | `game.tsx:63` | `session` はオブジェクトなので leave メッセージに `"[object Object]"` が入る。user は `"test"` 固定。 |
| B3 | `roomtable.tsx:104` | `withCredentials` を **リクエストボディ** に入れている（axios の config ではない）。Cookie が送られない。 |
| B4 | `roomtable.tsx:92,94` | 描画中に `row.roomId` を書き換え。`key={row.player1}` は undefined/重複しうる。 |
| B5 | `roomtable.tsx:103` | `<Link>` 遷移と入室 POST が競合（POST 完了前に遷移）。 |
| B6 | `room.tsx:9` | `useState(Object)` で `user` が常に truthy。ガード無効。 |
| B7 | `player.tsx:247` | `deck[0].imageURL` を console.log → 山札が空だとクラッシュ。 |
| B8 | `field.tsx:140,167` | `"public"` が deck にマップされている（意図不明）。stage だけ置換、他は挿入と挙動が不統一。 |
| B9 | `session.tsx`, `mycomponent.tsx` | レンダー中に `setState` → 無限ループ。未使用。 |
| B10 | `roomtable.tsx:106` vs `header.tsx` | ユーザー ID が `user.id` と `user.userId` で不一致。 |

### ws-simu（画像プロキシ）
| # | 問題 |
|---|------|
| S1 | `$_GET['url']` を無検証で `exif_imagetype` / `imagecreatefrom*` に渡す → **SSRF** と `file://`/`php://` ラッパー経由の **ローカルファイル読み取り**。 |
| S2 | JPEG/PNG 以外で `$image` 未定義のまま処理続行。 |
| S3 | 取得・判定・リサイズ・回転・出力が 1 関数。同じ URL を最大 4 回取得（`exif_imagetype` × 4）。 |

### ゴミ
- `test.txt`（1.1MB の YouTube HTML）、`public/images/background.png:Zone.Identifier`、雛形 `logo.svg`。

## 2. 目標アーキテクチャ

依存は常に内向き: `ui → application → domain`、`infrastructure → application(ports) / domain`。
配線は composition root だけが行う。

```
src/
  domain/                 # 純 TS。React / Pixi / axios / WebSocket を import しない
    card.ts               # Card 型（readonly、ワイヤ形状と一致）
    board.ts              # ZoneId, Board, 純粋関数 applyMove / emptyBoard
    protocol.ts           # ClientMessage / ServerMessage 判別共用体 + parseServerMessage（検証）
  application/
    ports.ts              # GameGateway, RoomApi, AuthApi インターフェース
    gameReducer.ts        # GameState と reducer（ServerMessage → 状態遷移）
  infrastructure/
    config.ts             # REACT_APP_API_BASE_URL / REACT_APP_WS_URL
    ws/WebSocketGameGateway.ts
    local/LocalGameGateway.ts   # バックエンド無しで動くインメモリ実装（開発・テスト・ソロ回し）
    http/HttpRoomApi.ts
  ui/
    hooks/useGame.ts, useRooms.ts
    pages/LoginPage, RoomPage, GamePage
    components/Header, RoomTable
    board/                # Pixi
      layout.ts           # ゾーン → 座標のデータ定義
      BoardStage.tsx, PlayerBoard.tsx, CardSprite.tsx, CardDetail.tsx, LogPanel.tsx
  app/
    services.tsx          # React Context による DI（gateway / api を注入）
    App.tsx
```

境界の強制: ESLint `no-restricted-imports` を `src/domain/**` に設定し、react / pixi / axios の import を禁止する。

## 3. フェーズ計画（各フェーズ終了時に build・test・型検査が通る）

| Phase | 内容 | 完了条件 |
|-------|------|----------|
| P0 | 安全網: ゴミ削除、未使用ファイル削除(B9)、壊れたテストを修正 | `CI=true build` と `test` が通る |
| P1 | ドメイン抽出: `card.ts` / `board.ts` / `protocol.ts`。不変な `applyMove`（B1, B8 を解消） | ドメイン単体テスト |
| P2 | ポート & アダプタ: `GameGateway`、WebSocket 実装、Local 実装、`config.ts`（C1, C4, B2） | gateway 契約テスト |
| P3 | UI 分解: `useGame` フック、レイアウトのデータ化、Pixi コンポーネント分割（C2, C6, B7） | build 通過、GamePage が Local で描画 |
| P4 | ルーム画面: `RoomApi` 経由、B3〜B6, B10 を修正 | RoomTable のテスト |
| P5 | ws-simu: URL 検証（http/https のみ、ホスト許可リスト）、1 回取得、関数分割（S1〜S3） | `php -l` と許可/拒否のスモークテスト |

## 4. やらないこと
- CRA → Vite 移行（別タスク。今回は依存構成を変えない）
- バックエンド再実装（ポートを切って Local 実装で代替するところまで）
- ゲームルール（フェーズ・ターン進行）の実装
- 相手フィールドの描画完成（ただし 2 プレイヤーを表現できる型にする）
