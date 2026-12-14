import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { fetchOwnWants, type OwnWant } from '../lib/want';
import { useMe } from './useMe';
import { usePageData } from './usePageData';
import { useInside } from './useSiteMode';
import { useWide } from './useWide';

/** 本人の頼んだ物。読みこむ前は null、読めなかったら 'failed'。 */
export type OwnWants = OwnWant[] | null | 'failed';

const OwnWantsContext = createContext<OwnWants>(null);

/** 本人だけの画面（Worker が、ログインしていない人をログインへ送る）。HTML の時点で、本人の物を読みに行ってよい。 */
export const isOwnPage = (kind: string | undefined): boolean => kind === 'hub' || kind === 'requests' || kind === 'request';

/**
 * 本人の頼んだ物を、骨組みで1回だけ読む（DESIGN005）。ハブ、頼んだ物、PC の左の列が、同じ答えを使う。
 * HTML は人で変えないので、載った後に GET /api/account/wants で読む（SPEC 10）。
 * 読むのは、本人だけの画面か、PC の幅でログインしていると分かったとき（左の列に出すため）だけ。モバイルのほかの画面では読まない（出す所がないため）。
 */
export function OwnWantsProvider({ children }: { children: ReactNode }) {
  const page = usePageData();
  const inside = useInside();
  const own = isOwnPage(page?.kind);
  const { user, ready } = useMe();
  const wide = useWide();
  // 準備中のページ（中に入れない人）では、読まない
  const wanted = inside && (own || (wide && ready && user !== null));
  const [wants, setWants] = useState<OwnWants>(null);
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (!wanted || asked) return;
    setAsked(true);
    fetchOwnWants()
      .then((list) => setWants(list ?? 'failed'))
      .catch(() => setWants('failed'));
  }, [wanted, asked]);
  return <OwnWantsContext.Provider value={wants}>{children}</OwnWantsContext.Provider>;
}

export const useOwnWants = (): OwnWants => useContext(OwnWantsContext);
