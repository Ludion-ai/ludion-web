import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { fetchMe, type AccountUser } from '../lib/account';

type Me = {
  /** ログインしている本人。読みこみの前と、ログインしていないときは null */
  user: AccountUser | null;
  /** GET /api/me の答えが来たか（ログインしていない、の答えも含む） */
  ready: boolean;
  /** 運営か。運営にだけ返る値（review_pending）で見分ける */
  operator: boolean;
};

const MeContext = createContext<Me>({ user: null, ready: false, operator: false });

/**
 * 新しいサイトの骨組みが読む、本人の情報（DESIGN002）。HTML は人によって変えないので、載った後に GET /api/me で読む（SPEC.md 10）。
 * 読むのは1回だけ。上の帯（ログインか、アカウントか）、ハブのあいさつ、「作る」の断りが使う。
 */
export function MeProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me>({ user: null, ready: false, operator: false });
  useEffect(() => {
    let current = true;
    fetchMe()
      .then((body) => current && setMe({ user: body.user, ready: true, operator: body.user?.review_pending !== undefined }))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);
  return <MeContext.Provider value={me}>{children}</MeContext.Provider>;
}

export const useMe = (): Me => useContext(MeContext);
