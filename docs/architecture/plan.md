# ws-front-pixi / ws-simu リアーキテクチャ計画

> 状態: **v3 — 実装完了（計画の Grilling 3 ラウンド + 実装の Grilling 2 ラウンドを反映）**。Grilling ログは末尾。

## 1. 現状診断

### ベースライン（2026-12-11 計測）
- `CI=true npm run build` → **失敗**（未使用 import 等の lint 警告がエラー扱い。B9 のファイルを消すだけでは通らない）
- `npm test` → **失敗**。最初の原因は Jest が axios 1.x の ESM を解釈できないこと（`room.tsx:2` で SyntaxError）。次の原因は Router なしの描画と、CRA 雛形の "learn react" 検証。
- バックエンド `api.ws-simu.top` は消失済み（ws-simu/readme.md）。元のワイヤ形式は復元できない（`game.tsx:51` と `:63` で session の形すら食い違う）。

### 結合の問題
| # | 場所 | 問題 |
|---|------|------|
| C1 | `game.tsx:47-92` | 画面が WebSocket を直接生成し、URL をハードコードし、JSON を文字列連結で組み立てている |
| C2 | `field.tsx:107-188` | 移動ロジックが描画コンポーネントの `useEffect` 内にあり、ゾーンごとの switch を手書きしている |
| C3 | `game.tsx:6-26` / `field.tsx:10-27` | メッセージ型を二重定義。全項目 optional で、init と move が一つの型に混在 |
| C4 | `room.tsx:6`, `roomtable.tsx:20`, `login.tsx:10`, `game.tsx:47` | API の URL を 4 箇所にハードコード |
| C5 | `roomtable.tsx:103-110` | 表示コンポーネントが axios を直接叩く |
| C6 | `player.tsx` | 座標付き `<Sprite>` のコピペ。レイアウトと描画が未分離。`f: any` |
| C7 | `card.ts` | 17 個の位置引数、全項目 optional、インスタンスの識別子なし |

### 正しさのバグ
| # | 場所 | バグ |
|---|------|------|
| B1 | `field.tsx:120-183`, `game.tsx:78` | effect 内で state を破壊的に変更しているため、反映が次の無関係な再描画まで 1 拍遅れる。`content={... : {}}` が毎レンダー新しいオブジェクトを作り、effect が毎回発火する |
| B2 | `game.tsx:63` | leave に `"[object Object]"` が入る。user は `"test"` 固定 |
| B3 | `roomtable.tsx:104` | `withCredentials` をリクエストボディに入れている。Cookie が送られない |
| B4 | `roomtable.tsx:92,94` | 描画中に `row.roomId` を書き換えている。`key={row.player1}` は undefined や重複になりうる |
| B5 | `roomtable.tsx:103` | `<Link>` による遷移と入室 POST が競合する |
| B6/B12 | `room.tsx:9-10` | `useState(Object)` は lazy initializer として扱われ `{}` になるので、ガードが効かない。`useState([Object])` は Object コンストラクタを 1 行として描画し、`Object.roomId` というグローバルを書き換える |
| B7 | `player.tsx:31` | `deck[0].imageURL` の log で、山札が空だとクラッシュ |
| B8 | `field.tsx:140,147,167` | stage への移動が `splice(n,1,..)` で **元のカードを消滅させる**。`public` が deck に混ざる |
| B9 | `session.tsx`, `mycomponent.tsx` | レンダー中に setState していて無限ループ。どちらも未使用 |
| B10 | `room.tsx:28` vs `roomtable.tsx:106` | ユーザー ID が `userId` と `id` で不一致 |
| B11 | `game.tsx:63` | StrictMode では mount→cleanup が即座に走り、CONNECTING 中の socket に send して InvalidStateError になる |
| B13 | `roomtable.tsx:11`, `log.tsx:4` 他 | 本番バンドルに `typescript` と `@testing-library/react` を import している |
| B14 | `field.tsx:60-88` | 全スロットが同じ Card インスタンスで、カードを識別できない |
| B15 | `field.tsx:177-183`, `:13` vs `:43` | init が climax を無視している。`hands` と `hand` の命名が不統一 |

### ws-simu（画像プロキシ）
| # | 問題 |
|---|------|
| S1 | `$_GET['url']` を無検証で使っている → SSRF と、`file://`/`php://` 経由のローカルファイル読み取り |
| S2 | JPEG/PNG 以外で `$image` が未定義のまま進む |
| S3 | 同じ URL を最大 4 回取得している。サイズとタイムアウトの上限がない。リダイレクトを追従してしまう。解凍爆弾を防げない |
| S4 | `index.php:31` が回転の判定に元画像ではなく目標サイズを使っている（横長画像が歪む）。ACAO を固定している |
| S5 | フロントからの呼び出し元が **ない**（画像はすべて `public/images`） |

### ゴミ
`test.txt`（1.1MB の YouTube HTML）、`public/images/background.png:Zone.Identifier`、`logo.svg`、`session.tsx`、`mycomponent.tsx`

## 2. 目標アーキテクチャ（3 層）

```
src/
  core/          # 純 TS。React / Pixi / axios / WebSocket / adapters / ui を import しない
    result.ts    # Result<T,E>
    card.ts      # Card（readonly、instanceId を持つ）
    board.ts     # Seat, ZoneId, PlayerBoard, Board, Move, applyMove（唯一の移動ロジック）
    protocol.ts  # ClientMessage / ServerMessage の判別共用体 + parseServerMessage（境界での検証）
    gameReducer.ts  # GameState と reducer（ServerMessage・接続状態 → 状態）
    ports.ts     # GameGateway, RoomApi（型のみ）
  adapters/      # core にだけ依存する
    config.ts
    local/       # LocalGameGateway, LocalRoomApi, sampleDeck（バックエンド無しで動く既定実装）
    ws/WebSocketGameGateway.ts   # socket factory を注入可能
    http/HttpRoomApi.ts
  ui/            # core に依存する。adapters を知るのは services.tsx（composition root）だけ
    services.tsx, App.tsx
    hooks/       # useGame, useRooms
    pages/       # LoginPage, RoomPage, GamePage
    components/  # Header, RoomTable, MoveControls
    board/       # layout.ts（データ）, BoardStage, PlayerArea, CardSprite, CardDetail, LogPanel
```

### 主要な決定
- **D1 移動ロジックは一つ**: `applyMove(board, move): Result<Board, MoveError>` だけが移動ロジックを持つ。LocalGameGateway は権威側の Board を持ち、`applyMove` が成功したときだけ `moved` を配信し、失敗時は送信元へ `error` を返す。reducer は受信した `moved` に同じ `applyMove` を適用する。失敗した場合は **board の参照を変えず**、ログに 1 行追加する。Local が import してよいのは `core/*` だけ。
- **D2 盤面の形**: `Board = Record<Seat, PlayerBoard>`。`PlayerBoard = { piles: Record<PileZone, Card[]>, stage: (Card|null)[5], climax: Card|null }`。`Move = { seat, from: {zone,index}, to: {zone,index} }`。
- **D3 舞台のルール（ヴァイスシュヴァルツ準拠、v4 で改訂）**: 舞台の外から埋まった枠にキャラを置くと、元のキャラは控え室に置かれる（**潰して出す**）。舞台から控え室に置かれたキャラは、もといた枠を `encoreSlots` に記録し、**基本のアンコール**（ストックの上から 3 枚を控え室に置き、もといた枠に【レスト】して置く）を行える。舞台内の移動で移動先にキャラがいれば入れ替える。舞台のキャラは向き（スタンド／レスト／リバース）を持つ。クライマックス置場は上書きしない。盤面を変える操作は `Action`（move / encore / orient）で表し、`applyAction` が唯一の更新ロジックになる。`public` は独立したゾーン `resolution`（解決領域）にする。範囲外の index と空の移動元はエラーにする（黙って空振りしない）。
- **D4 プロトコル**: 元のサーバとの互換は目標にしない。`core/protocol.ts` を唯一の正とする。WS 実装はそれを話す薄い層にとどめる。
- **D5 既定はローカル**: `REACT_APP_API_BASE_URL` / `REACT_APP_WS_URL` が未設定なら Local 実装を配線する。どちらか一方が未設定なら、その側だけ Local にする。
- **D7 席の権限**: `connect` は `seat: Seat | 'observer'` を受け取り、join にも含める。権威側（Local）は `move.seat !== 接続の席` を拒否する。URL の `?seat=` は `/^[01]$/` だけを受け付け、それ以外は観戦にする。
- **D8 位置の規約**: pile は index 0 が一番上。移動先の index は、移動元から取り除いた後の配列への挿入位置。表示（`display:'top'`）も `cards[0]` を出す。旧実装は「表示は末尾、移動は先頭」で食い違っていた。
- **D6 境界の強制**: package.json の `eslintConfig.overrides` で、`src/core/**` について `react*`, `@pixi/*`, `pixi.js`, `axios`, `**/adapters/**`, `**/ui/**` の import を禁止する。さらに `require()`（no-restricted-modules）と I/O を行うグローバル（`WebSocket`, `fetch`, `XMLHttpRequest`, `window`, `document`, `localStorage`）も禁止する。`src/adapters/**` については `**/ui/**`, `react*`, `@pixi/*`, `pixi.js` を禁止する。

## 3. フェーズ計画（各フェーズ終了時に `CI=true build` と `test` が通る）

| Phase | 内容 | 完了条件 |
|-------|------|----------|
| P0 | ゴミと未使用ファイルを削除。jest に `moduleNameMapper: ^axios$ → axios/dist/node/axios.cjs` を設定。App.test を MemoryRouter で書き直す | test が通る（**実施時の逸脱**: 旧ファイルは P3 で置き換えるため、lint 修正は P3 に寄せた。build が green になるのは P3 から） |
| P1 | core: result / card / board / protocol / gameReducer / ports | 単体テスト（不正な move で board の参照が変わらないことを含む） |
| P2 | adapters: config、Local、WS（Fake socket で送信 JSON と受信 parse、CONNECTING 中に close しても送信しないこと(B11)を検証）、Http（B3） | adapter テスト |
| P3/P4 | ui: services の DI、useGame / useRooms、ページ、Pixi 分割、RoomTable（B4〜B6, B10 は await してから遷移）。旧ファイルを削除。境界 lint を有効化 | `renderHook(useGame)` + Local で move を流して state を検証。RoomTable のテスト。`@pixi/react` を jest.mock |
| P5 | ws-simu: 既定は全拒否。`config.php` で ALLOWED_HOSTS / ALLOWED_ORIGIN を設定。https のみ、手動リダイレクト最大 3 回（各ホップを再検証）、private/reserved IP の拒否と `CURLOPT_RESOLVE` によるピン留め、5 秒・5MB の上限、`getimagesizefromstring` で 4096² 以下、元画像の縦横で回転を判定。`validateUrl` を純関数にして CLI テスト | `php -l` + CLI テスト |

## 3b. P6 — ターン・フェイズと WS 定型処理（v5 ドラフト、Grilling 前）

### 目的
いまは 1 枚ずつ手で動かす必要がある WS の手順を、**1 操作 = 1 Action** にまとめる。ルール判断（どのカードを選ぶか、効果の処理など）はプレイヤーに残し、機械的な処理だけを自動化する。

### 追加する Action（すべて `applyAction` を通る。権限は D7 と同じく「自分の席の盤面だけ」）
| Action | 処理 |
|---|---|
| `draw {seat, count}` | 山札の上から count 枚を手札へ |
| `shuffleDeck {seat}` | 山札をシャッフル |
| `clockFromHand {seat, instanceId}` | クロックフェイズ: 手札 1 枚をクロックへ置き、2 枚ドロー |
| `payStock {seat, count}` | コスト: ストックの上から count 枚を控え室へ |
| `triggerCheck {seat}` | 山札の上を 1 枚公開し（ログにトリガーを出す）、ストックへ |
| `damage {seat, amount}` | 1 枚ずつ山札の上から解決領域へ。**クライマックスが出たらキャンセル**（解決領域のカードを控え室へ）、出なければ全部クロックへ |
| `levelUp {seat, instanceId}` | クロックが 7 枚以上のとき、古い 7 枚から選んだ 1 枚をレベル置場へ、残り 6 枚を控え室へ |
| `nextPhase {seat}` | ターンプレイヤーだけが実行できる。次のフェイズに入るときの自動処理を行う（下表） |

### ターンとフェイズ
`Board` に `turn: { number, active: Seat, phase }` を追加する。フェイズは スタンド → ドロー → クロック → メイン → クライマックス → アタック → アンコール → エンド → （相手のスタンド）。

| 入るフェイズ | 自動処理 |
|---|---|
| スタンド | ターンプレイヤーのレストのキャラをスタンド |
| ドロー | ターンプレイヤーが 1 枚ドロー |
| アンコール | ターンプレイヤー → 相手の順に、リバースのキャラを控え室へ（アンコール候補になる） |
| エンド | ターンプレイヤーのクライマックス置場のカードを控え室へ。アンコール候補を全消去（アンコールできる期間の終了。前回の未決 2 を解消） |
| エンドの次 | ターン番号 +1、相手がターンプレイヤーになり、スタンドフェイズの自動処理を行う |

### 乱数（シャッフル）の決め方
- core は純粋関数のままにする。`applyAction(board, action, seed)` とし、シャッフルは seed から作る決定的な PRNG（mulberry32）で行う。
- **seed は権威側（Local / 将来の WS サーバ）が決める**。クライアントは seed なしで action を送り、サーバは `applied {action, seed}` を配信する。全クライアントが同じ seed で同じ結果を再現できる。クライアントが seed を選べないので、シャッフルを操作できない。

### 自動リフレッシュ（ルール処理）
- どの Action の後でも、山札が 0 枚で控え室にカードがあれば、控え室をシャッフルして山札にし、**リフレッシュポイント**（山札の上 1 枚をクロックへ。キャンセルなし）を行う。
- ダメージやドローの途中で山札が尽きたら、その時点でリフレッシュし、残りの処理を続ける。リフレッシュポイントは Action の最後にまとめて適用する。
- 山札も控え室も空なら、それ以上引けない旨をエラーにする。

### コード配置
`board.ts` が肥大化しているので分割する: `board.ts`（型と基本操作）/ `rng.ts` / `procedures.ts`（WS 定型処理）/ `turn.ts`（フェイズ）/ `actions.ts`（Action の定義と `applyAction` の振り分け）。

### UI
`ProcedureControls`（ドロー・シャッフル・ストック払い・トリガーチェック・ダメージ・クロック・レベルアップ）と、フェイズ表示・「次のフェイズへ」ボタン。サンプルデッキを 50 枚（うちクライマックス 8 枚）にする。

### やらないこと（P6 の範囲外）
アタック宣言とバトルの自動化、トリガーアイコンの効果処理、カード効果、手札 7 枚超の自動破棄（エンドフェイズでログに注意を出すだけ）、勝敗判定（レベル 4 はログで知らせるだけ）、隠蔽情報の秘匿。

## 4. やらないこと
- CRA → Vite 移行、バックエンドの再実装、ゲームルール（フェーズやターン進行）
- 元サーバのワイヤ互換（D4）
- 相手フィールドの操作 UI（型と描画は 2 席に対応させる）
- **隠蔽情報のサーバ側での秘匿**: 現状の snapshot は盤面全体（相手の手札・山の順序）を含み、描画で裏向きにしているだけ。WS サーバを実装する際に、席ごとの射影 `viewFor(board, seat)` を core に足す。

### 挙動変更（明示）
- 舞台は潰して出せる（D3）。クライマックス置場の埋まった枠への移動は拒否。不正な移動はエラーとしてログに出る（旧: 黙って空振り、またはカードが消滅）
- `public` → `resolution`
- 山の表示を一番上（index 0）に統一（D8）
- 64 個の移動ボタン → 移動元・移動先を選ぶフォーム
- ルーム一覧の**ページングを削除**（旧実装の `slice(page*rowsPerPage…)` は、ページ切替の UI がなく実質使われていなかった。部屋数が増えたら MUI の TablePagination で戻す）
- 画像プロキシ: 比率を維持して縮小（旧: 400×599 に引き伸ばし）、横長は常に回転

## 5. 未決事項（推奨で仮決定済み。人間の確認待ち）
1. ~~stage の埋まったスロットへの移動~~ → ユーザーの指示により WS ルール（潰して出す + 3 コストアンコール）で確定（D3）。残る確認事項: 潰されたキャラをアンコールしたとき、その枠に今いるキャラは控え室に置く実装にしている（舞台にキャラを置くときの共通ルールを適用）
2. 画像プロキシ → **全拒否の既定で残す**。画像ホストが決まったら `config.php` に追記する。削除でもよい。
3. 本番 PHP に curl / gd 拡張が入っているか（デプロイ先の確認が必要）

## Grilling ログ
- **R1**（独立したサブエージェント、16 問）: 計画修正 14 件、未決 2 件。主な修正: 5 層→3 層、applyMove を唯一の移動ロジックにする、B1/B7/B10 の診断を訂正、B11〜B15 を追加、テスト失敗の原因（axios ESM）を特定、Pixi は jsdom で描画できないので完了条件を hook テストに変更、プロキシの redirect・サイズ・IP ピン留め。
- **R2**（R1 の修正自体を詰問、7 問）: 修正 2 件（不正な move のテスト、Board/Move に Seat を追加）。未決 1 件（本番の PHP 拡張）。
- **R3**: 新しい修正なし → 収束。

### 実装の Grilling（独立したサブエージェント、実装差分に対して）
- **I-R1**（14 問）: 計画修正 11 件、未決 1 件。実在した欠陥:
  - Local で snapshot を配送時に読んでいたため、接続直後の move が**二重適用**された → 接続時に同期取得（再現テストあり）
  - 席の検証がなく、観戦者でも P1 を動かせた。`?seat=` の空文字が P0 になった → D7
  - 山の「上」が移動と表示で逆（旧実装由来） → D8
  - `isCard` が 5 項目しか見ていない、instanceId の重複が通る → 全項目を検査し、一意性も検査
  - core で `require()` と `fetch`/`WebSocket` が lint をすり抜ける → D6 を拡張
  - PHP: 末尾ドット付きホストで `CURLOPT_RESOLVE` のピン留めが外れ、DNS を引き直す。環境変数のプロキシでピン留めが無効になる。`::127.0.0.1`・6to4・NAT64 local-use・198.18/15・マルチキャストが公開判定。タイムアウトがホップごと
- **I-R2**（修正案への詰問、4 問）: すべて OK → 収束。
- 未決 → 「やらないこと」に移した: 隠蔽情報のサーバ側での秘匿。
