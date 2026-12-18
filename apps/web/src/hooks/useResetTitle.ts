import { useEffect } from 'react';
import { useCopy } from './useCopy';

/** Worker が入れたページの題名は、読み込み直さずにホームへ移ると残ってしまうので、ページを離れるときに戻す。 */
export function useResetTitle(): void {
  const { brand } = useCopy();
  useEffect(
    () => () => {
      document.title = brand;
    },
    [brand],
  );
}
