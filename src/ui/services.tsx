/**
 * Composition root。adapters を知ってよいのは ui 層ではこのファイルだけ（eslint で強制）。
 * 他の ui コードは useServices() 経由で core/ports のインターフェースだけを使う。
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { AppConfig } from '../adapters/config';
import { HttpRoomApi } from '../adapters/http/HttpRoomApi';
import { LocalGameGateway } from '../adapters/local/LocalGameGateway';
import { LocalRoomApi } from '../adapters/local/LocalRoomApi';
import { WebSocketGameGateway } from '../adapters/ws/WebSocketGameGateway';
import type { GameGateway, RoomApi } from '../core/ports';

export interface Services {
  readonly gameGateway: GameGateway;
  readonly roomApi: RoomApi;
}

export function createServices(config: AppConfig): Services {
  return {
    gameGateway: config.wsUrl ? new WebSocketGameGateway(config.wsUrl) : new LocalGameGateway(),
    roomApi: config.apiBaseUrl ? new HttpRoomApi(config.apiBaseUrl) : new LocalRoomApi(),
  };
}

const ServicesContext = createContext<Services | null>(null);

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

export function useServices(): Services {
  const s = useContext(ServicesContext);
  if (!s) throw new Error('ServicesProvider の外で useServices が呼ばれました');
  return s;
}
