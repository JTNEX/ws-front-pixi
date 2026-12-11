/** 環境変数から接続先を読む。未設定ならローカル実装を使う（バックエンドが存在しなくても動く）。 */
export interface AppConfig {
  readonly apiBaseUrl: string | null;
  readonly wsUrl: string | null;
}

const nonEmpty = (v: string | undefined): string | null => (v && v.trim() !== '' ? v.trim() : null);

export function readConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  return {
    apiBaseUrl: nonEmpty(env.REACT_APP_API_BASE_URL),
    wsUrl: nonEmpty(env.REACT_APP_WS_URL),
  };
}
