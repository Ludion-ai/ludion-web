import { useSyncExternalStore } from 'react';

/** PC の形になる幅（SPEC「20」。帯も、ページの並びも、この境で替わる）。 */
const WIDE = '(min-width: 1024px)';

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(WIDE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/**
 * 今、PC の幅か（DESIGN004）。並びを替えるためには使わない（並びは CSS で替える。HTML は端末で変えない）。
 * 使うのは、動きだけ：PC でしか見えない物を、モバイルで読みに行かない、など。
 * サーバーと、載る前は false。載った後に、本当の幅になる。
 */
export function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}
