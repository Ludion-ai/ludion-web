import type { ReactNode } from 'react';

/**
 * 暗い舞台（DESIGN002。index.css の stage、aurora、grain）。暗い地に、ゆっくり動く光と粒を置く。
 * ガラス（glass）は、この上でだけ使う。光と粒は飾りで、読み上げには出さない。動きを減らす設定では、光は止まる。
 */
export function Stage({ children, className = '', as: Tag = 'section', ...rest }: { children: ReactNode; className?: string; as?: 'section' | 'div' } & Record<`data-${string}`, string | boolean | undefined>) {
  return (
    <Tag {...rest} className={`stage ${className}`}>
      <div aria-hidden="true" className="aurora" />
      <div aria-hidden="true" className="grain" />
      {children}
    </Tag>
  );
}
