import { useEffect, useRef, type ReactNode } from 'react';

/**
 * 見えたときに、下から少し上がって現れる入れ物（DESIGN001。index.css の data-reveal）。
 * HTML の時点では隠さない。載った後に、画面の下にある物だけを隠し、見えたら出す。
 * だから、スクリプトが動かない所でも、最初の画面でも、中身は消えない。動きを減らす設定では何もしない。
 */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (node.getBoundingClientRect().top < window.innerHeight) return;
    node.setAttribute('data-reveal', 'wait');
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        node.setAttribute('data-reveal', 'in');
        observer.disconnect();
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} data-reveal="" className={className}>
      {children}
    </div>
  );
}
