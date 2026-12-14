import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { Action } from '../../core/actions';
import { gameReducer, initialGameState } from '../../core/gameReducer';
import type { GameSession, SeatChoice, User } from '../../core/ports';
import { useServices } from '../services';

/** ゲーム接続のライフサイクルと状態。通信手段は GameGateway に隠れている。 */
export function useGame(roomId: string, user: User | null, seat: SeatChoice) {
  const { gameGateway } = useServices();
  const [state, dispatch] = useReducer(gameReducer, initialGameState);
  const sessionRef = useRef<GameSession | null>(null);

  useEffect(() => {
    if (!user) return;
    const session = gameGateway.connect(
      { roomId, user, seat },
      {
        onMessage: (message) => dispatch({ type: 'server', message }),
        onStatus: (status) => dispatch({ type: 'status', status }),
        onNotice: (text) => dispatch({ type: 'notice', text }),
      },
    );
    sessionRef.current = session;
    return () => {
      session.close();
      if (sessionRef.current === session) sessionRef.current = null;
    };
  }, [gameGateway, roomId, user, seat]);

  const perform = useCallback((a: Action) => {
    if (sessionRef.current) sessionRef.current.sendAction(a);
    else dispatch({ type: 'notice', text: '未接続のため操作できません' });
  }, []);

  return { state, perform };
}
