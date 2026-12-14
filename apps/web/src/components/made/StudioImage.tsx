import { useCopy } from '../../hooks/useCopy';
import type { MadeSlug } from '../../made';

/** 一覧と入口は軽い絵だけ。形と同じ設計から撮った、背景が透明な正方形の絵。 */
export function StudioImage({ slug, open = false, sizes, priority = false, decorative = false }: {
  slug: MadeSlug;
  open?: boolean;
  sizes: string;
  priority?: boolean;
  decorative?: boolean;
}) {
  const text = useCopy().site.made;
  const base = `/site/studio/${slug}-${open ? 'open' : 'closed'}`;
  const widths = slug === 'keypad-4' ? [360, 800, 1440] : [360, 800];
  return (
    <img
      src={`${base}-800.webp`}
      srcSet={widths.map((width) => `${base}-${width}.webp ${width}w`).join(', ')}
      sizes={sizes}
      width={800}
      height={800}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      draggable={false}
      alt={decorative ? '' : text.alt(text.items[slug].name, open ? text.views.exploded : text.views.closed)}
    />
  );
}
