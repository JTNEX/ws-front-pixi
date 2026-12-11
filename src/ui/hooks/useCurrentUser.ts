import { useEffect, useState } from 'react';
import type { User } from '../../core/ports';
import { useServices } from '../services';

export function useCurrentUser(): { user: User | null; error: string | null } {
  const { roomApi } = useServices();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    roomApi.me().then(
      (u) => active && setUser(u),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      active = false;
    };
  }, [roomApi]);
  return { user, error };
}
