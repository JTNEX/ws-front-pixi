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

## 3b. P6 — ターン・フェイズと WS 定型処理（v5、Grilling 反映済み）

### 目的
いまは 1 枚ずつ手で動かす必要がある WS の手順を、**1 操作 = 1 Action** にまとめる。選択（どのカードを選ぶか、効果の処理など）はプレイヤーに残し、機械的な処理だけを自動化する。

### 状態の形
- `Game = { players: Board; turn: Turn; mulliganDone: Record<Seat, boolean> }`、`Turn = { number, active: Seat, phase }`。`Board`（席 → PlayerBoard）は変えない。snapshot は Game を送る。
- フェイズ: `setup`（開始前の準備）→ スタンド → ドロー → クロック → メイン → クライマックス → アタック → アンコール → エンド →（相手のスタンド）。先攻は P0。
- カード種別の規約: `isClimax(card) = card.cardType === 'Climax'`（core/card.ts）。
- pile の規約（D8）は全ゾーン共通で index 0 が最新。クロックとレベルは古い順に左から並べて表示する（表示側で逆順）。

### Action（すべて `applyAction(game, action, random)` を通る。P7 で seed から注入された乱数に変更）
| Action | 処理 |
|---|---|
| `draw {seat, count}` | 山札の上から count 枚を手札へ |
| `shuffleDeck {seat}` | 山札をシャッフル |
| `mulligan {seat, instanceIds}` | setup のみ。選んだ手札を控え室へ置き、同じ枚数を引く |
| `clockFromHand {seat, instanceId}` | 手札 1 枚をクロックへ置き、2 枚ドロー |
| `payStock {seat, count}` | ストックの上から count 枚を控え室へ |
| `triggerCheck {seat}` | 山札の上を 1 枚ストックへ（ログにトリガーアイコンを出す） |
| `damage {seat, amount}` | **防御側が自分の席に対して送る**。1 点ずつ山札の上を公開する。CX が出たら、**そのダメージで公開したカード（CX を含む）だけ**を控え室へ置き、残りは与えない。出なければ公開したカードを全部クロックへ。解決領域のほかのカードには触れない |
| `levelUp {seat, instanceId}` | クロックが 7 枚以上のとき、**古い 7 枚**（`clock.slice(-7)`）から選んだ 1 枚をレベル置場へ、残り 6 枚を控え室へ。14 枚以上なら繰り返し実行する。7 枚以上の間は UI に「レベルアップ待ち」を出す |
| `nextPhase {seat}` | core で `seat === turn.active` を検査する（違えば `not-your-turn`） |

フェイズの自動処理: スタンド（入るとき）= 手番側のレストをスタンド ／ ドロー（入るとき）= 1 枚引く ／ アンコール（入るとき）= 手番側 → 相手の順に、リバースのキャラを控え室へ（アンコール候補になり、アンコールの解決は手動）／ エンド（**出るとき**）= 手番側の CX を控え室へ置き、アンコール候補を全消去し、手札が 7 枚を超えていればログで注意する。その後、ターン交代してスタンドの処理を行う。

### D7 の改訂
Action は `actionSeat` の席の接続だけが送れる（Local で検査）。手番の検査は core で行う。ルール処理（アンコールステップ、エンドの処理）は両席に作用してよい。

### 乱数とリフレッシュ
- `applied` は `{action, seed: uint32}` で、seed は**必須**（parse で検査）。seed は権威側が生成する（Local は注入可能な `nextSeed`）。クライアントは seed を選べない。
- **リフレッシュ（ルール処理）**: どの Action の中・後でも、山札が 0 枚になった時点で、控え室をシャッフルして山札にする（解決領域・公開中のカードは対象外）。**リフレッシュポイント**（山札の上 1 枚をクロックへ、キャンセルなし）は回数分を Action の最後に処理する。その途中で再び 0 枚になれば再リフレッシュする。控え室も空なら処理できた分だけを適用し、ログに「敗北条件（リフレッシュ不能）」を出す（エラーにはしない）。
- 暫定方式: seed を配信すると、山札の順はクライアントで計算できてしまう。→ **P7 で状態同期に置き換えた**（applied と seed の配信は廃止）。
- 見送り: `seq` と resync（WS サーバの実装時に入れる。Local は同一プロセスなので乖離しない）。

### コード配置とテスト
`board.ts`（盤面の型と移動・アンコール・向き）/ `rng.ts` / `procedures.ts`（WS 定型処理とリフレッシュ）/ `game.ts`（Game、フェイズ遷移）/ `actions.ts`（Action の定義、`applyAction` の振り分け、説明文）。テスト: すべての Action 種別の往復（`Record<Action['type'], Action>` でサンプルの漏れを型で検出）、**不変条件**（任意の Action 列の後も、カードの総数と instanceId の集合が保存される。seed は固定）。

### 範囲外
アタック宣言とバトルの自動化、トリガーアイコンの効果処理、カード効果、手札 7 枚超の自動破棄、勝敗の確定（ログで知らせるだけ）。隠蔽情報の秘匿は P7 で行った。

### 人間に確認したいこと（推奨で仮決定）
1. ゲーム開始の処理は setup フェイズとして含めた（シャッフル・ドロー・マリガンはボタン）。先攻は P0 固定。マリガンは各席 1 回（0 枚＝「マリガンしない」も 1 回と数える）で、両者が済むまで setup から進めない（`opponent-not-ready`）。
2. アンコールステップのリバースのキャラは一括で控え室へ（アンコールの解決は手動）。
3. エンドフェイズ内の順序（手札調整 → CX → ターン終了時の処理）と、クロックの 2 ドローとレベルアップの前後は、公式の総合ルールでの確認をお願いしたい。
4. damage は防御側が押す。

## 3c. P7 — 隠蔽情報の秘匿（v2、Grilling 反映済み）

### 問題
P6 までは、全員に全盤面（Game）を送り、`applied {action, seed}` を各クライアントが再生していた。この方式では次の情報が漏れる。
- 相手の手札
- 山札の並び（seed とアルゴリズムが分かれば計算できる）
- ストックの中身

クライアントが再生するには全情報が要るので、この方式のままでは秘匿できない。

### 決定
- **E1 状態同期に切り替える。** 権威側だけが Game と乱数を持つ。操作のたびに、接続ごとに **その席から見えるビュー（GameView）** を作って送る。クライアントは applyAction を実行せず、受け取ったビューを表示するだけにする。
  - `applied {action, seed}` を廃止し、`update {game: GameView, log: string[]}` にする。
  - seed は外に出ない。
  - **それだけでは足りない**（P7-R1 #1）。mulberry32 は状態が 32bit しかないため、入力の並び（初期デッキやリフレッシュ前の控え室）が分かっていれば、公開されたカード数枚から総当たりで seed を特定し、山札の並びを全部復元できる。
  - そこで、applyAction は `random: () => number` を受け取る形にした。権威側は暗号論的乱数（`adapters/secureRandom.ts`、53bit/回、乱数源がなければ例外）を注入する。mulberry32 はテストで結果を固定するためだけに使う。
- **E2 見えるかどうかの規則**（core/view.ts の `VISIBILITY` に 1 か所で定義）:
  - deck・stock: 誰にも見えない。枚数だけ送る。自分の山札も順番は分からない。
  - hand: 持ち主だけに見える。観戦者には誰の手札も見えない。
  - waitingRoom・clock・level・memory・resolution・stage・climax・encoreSlots: 全員に見える。
- **E3 型で分ける。** `PileView = { count: number; cards: readonly Card[] | null }`（null = 裏向き）。UI と gameReducer は `GameView` だけを扱い、`Game` 型を受け取らない。そのため、隠すはずの情報を UI が誤って使うと型エラーになる。
- **E4 隠したカードは instanceId も送らない。** ID が残ると、シャッフル前後の対応やリフレッシュ後の並びを追跡できてしまう。実サーバでは、ID にデッキリストの位置などの意味を持たせず、不透明な乱数で振ること（sample の `s{seat}-{位置}` は Local 専用）。
- **E5 権威側の処理を core/room.ts に切り出す。** `handleAction(game, from: SeatChoice, action, random)` が、席の権限の検査、applyAction、ログ行の生成までを行う。LocalGameGateway と将来の WebSocket サーバの両方が使える関数にする。エラーは送った本人にだけ返す（エラーの中身は公開情報だけから作られる）。サーバ側の入力検証として `parseClientMessage` を用意した。
- **E6 ログは全員共通。** 手札の位置はログに出さない（`hand → stage[0]`）。手札の位置から、そのカードをいつ引いたかが分かってしまうため。山札・ストックの位置（上か下か）は公開の情報なので出す。ログに出るのは公開情報だけ（クロック・トリガー・ダメージなどで公開されるカード名と、枚数）。自分だけに見えるログ（引いたカード名など）は今回は入れない。

### 影響
- protocol: `snapshot {game: GameView}` と `update {game, log}` を検証する。`isGameView` では次を確かめる。
  - `cards` が null でなければ `cards.length === count`
  - 見えている instanceId が一意
  - encoreSlots が控え室の公開カードを指す
  - 山札 0 なのに控え室が残っていない
- UI:
  - PlayerArea は `cards === null` のゾーンを裏向きで `count` 枚分描画する。layout の faceDown / hiddenFromOpponent は廃止し、見えるかどうかはサーバが決める。
  - ProcedureControls と StageControls は枚数を `count` から読む。
- `needsLevelUp` と `levelUpCandidates` は、クロック（公開情報）だけを引数に取る形にする。
- 通信量は増える（操作ごとに全ビュー、数十 KB）。いまは許容する。

### 範囲外
- 席と利用者の認証。Local の「P{s} に切り替え」は、1 人で両席を回す開発用。実サーバでは enterRoom の結果で席を縛る必要がある。
- 自分だけに見えるログ。
- 差分配信と seq/resync。
- 裏向きのメモリーとマーカー（いまの memory は常に公開）。
- 「山札の上から N 枚を自分だけ見る」効果。自分だけに見えるビューかログが必要になる。
- Local（同じタブ内のサーバ）では秘匿は成り立たない。権威側の Game が UI と同じヒープにあるため。Local は開発用。

## 4. やらないこと
- CRA → Vite 移行、バックエンドの再実装、ゲームルール（フェーズやターン進行）
- 元サーバのワイヤ互換（D4）
- 相手フィールドの操作 UI（型と描画は 2 席に対応させる）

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
- 未決 → 「やらないこと」に移した: 隠蔽情報のサーバ側での秘匿（→ P7 で実施済み）。

### P6 計画の Grilling
- **P6-R1**（15 問）: 計画修正 13 件。キャンセル時に控え室へ置く範囲、damage を送る側（D7 との矛盾）、レベルアップの 7 枚は古い順（D8 と整合）、リフレッシュの途中発生とループ、リフレッシュ不能をエラーにせず敗北条件のログにする、エンドの処理は出るときに行う、CX の判定規約、seed の必須化と隠蔽との非両立、Board と turn の分離、手番の検査を core で行う、Action の往復テストと不変条件テスト。
- **P6-R2**: 修正案への詰問 4 問はすべて OK → 収束。`seq`/resync は YAGNI として見送り（自己判断）。

### P6 実装の Grilling
- **P6-I-R1**:
  - 指摘:
    - 先攻がスタンドへ進むと後攻がマリガンできない（#4）
    - マリガンが何度でもできる（#5）
    - snapshot の検証漏れ。控え室にない encoreSlots、リフレッシュされていない山札 0（#6）
    - 重複 ID が「手札にない」と報告される（#7）
    - 枚数入力を空にできず、上限もない（#8）
    - useTexture が URL 変更時に前のカードを出し続け、失敗を永久に記憶する（#9）
    - コメントの誤り（#11）
  - 修正:
    - #4/#5 は案 (a) を採用。`mulliganDone` を Game に持ち、マリガンは setup 中に 1 回だけ、両者が済むまで setup から進めない。
    - #6: `isConsistent` を追加。
    - #7: `duplicate-ids` を追加。
    - #8: `parseCount` を追加し、無効な値ではボタンを無効化。
    - #9: 失敗は 60 秒後に再試行。キャッシュを見てリセットし、climax に key を付ける。
  - テストを追加し、ブラウザ E2E を確認した（相手の準備待ちで進めない → 両者のマリガン後に 1 ターン一巡、エラー 0）。

### P7 計画の Grilling
- **P7-R1**（28 問）: 計画修正 11 件、OK 15 件、未決 2 件。
  - 計画修正:
    - 32bit PRNG による並びの復元（暗号論的乱数の注入に変更）
    - ログに出る手札の位置
    - instanceId を不透明にする
    - handleAction の席を SeatChoice にする
    - listener ごとに席を持たせる
    - GameView.viewer と、見えるゾーンの厳密な検査
    - VISIBILITY を Record 型にする
    - PlayerArea 内のコンポーネントの改名
    - ui から applyAction・Game・rng・room を import できないよう lint で禁止
    - テスト計画
    - §4 と古いコメントの掃除
  - 未決の 2 件（裏向きメモリー、自分だけ見る効果）は範囲外として明記した。
- 実装で確かめたこと:
  - 視点ごと（P0・P1・観戦者）に、見えないカードの名前と ID がビューに含まれない。
  - 任意の操作列 300 手で、同じ非公開ゾーンにとどまったカードが、ログにもビューにも出ない。
  - Local の配信に seed が含まれない。
  - わざと漏らす変更を 2 通り入れて（ストックを送る、シャッフル時に山札の一番上の名前をログに出す）、テストが落ちることを確認した。

### P7 実装の Grilling
- **P7-I-R1**（9 件）: すべて修正した。
  - #1（中）非公開ゾーンを経由しても instanceId が変わらず、同名カードの枚数が推測できる。
    → `reissueHiddenIds` を追加した。権威側で、手札・山札・ストックに別の場所から入ったカードに新しい不透明な ID を振る。開始時（`startGame`）にも振り直す。
  - #2（中）席を切り替えると、前の席のビュー（前の席の手札）が表向きで残る。
    → connecting のときに盤面を捨てる。GamePage は、要求した席と `viewer` が一致するビューだけを表示する。
  - #3 受信したビューの viewer を、要求した席と照合していない。
    → WebSocketGameGateway で照合し、一致しなければ notice にする。
  - #4 jsdom には crypto がない。乱数の例外がクリックハンドラまで飛ぶ。
    → setupTests に Node の webcrypto を入れた。Local は例外を error メッセージにして返す。
  - #5 同じ listener を 2 回 connect すると混線する。
    → 接続ごとのオブジェクトで管理する。
  - #6 ビューが権威側の Game と参照を共有している。
    → Local は配信するメッセージを複製する。
  - #7 ログが山札の位置まで隠していた。
    → 隠すのは手札だけにした。
  - #8・#9 テストの不足。
    → `pileSlots` を純粋なモジュールに切り出してテストした。視点 1 と観戦者のビューの受理テストを足した。漏れ検査は、非手番の操作・舞台→手札・アンコールを含め、権威側と同じ `handleAction` を通し、名前も検査するようにした。
  - ID の振り直しを外す変更を入れると、回帰テストが落ちることを確認した。
