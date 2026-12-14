import { useEffect, type RefObject } from 'react';
import { attachLens, type LensOptions } from '../lib/lens';

/** 要素を、うしろが曲がって見えるガラスにする（DESIGN003。lib/lens.ts）。載った後に付けるので、HTML は変わらない。 */
export function useLens(ref: RefObject<HTMLElement | null>, { bezel, scale, blur }: LensOptions = {}): void {
  useEffect(() => (ref.current ? attachLens(ref.current, { bezel, scale, blur }) : undefined), [ref, bezel, scale, blur]);
}
