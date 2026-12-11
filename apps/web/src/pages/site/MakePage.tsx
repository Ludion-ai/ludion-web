import { useEffect, useState } from 'react';
import { WantForm } from '../../components/WantForm';
import { useCopy } from '../../hooks/useCopy';
import { Phrases } from './LandingPage';

/**
 * 作る場所（SOON001）。いまは、欲しい物を言う所まで。AI の設計と工場はまだないので、送っても注文にはならないと書く。
 * 主な動作は「送る」の1つ。送った物は、だれが送ったかを結ばずに置く（worker/want.ts）。
 */
export function MakePage() {
  const copy = useCopy();
  const text = copy.site.make;
  const [sent, setSent] = useState(false);
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  return (
    <div data-make className="mx-auto max-w-[980px]">
      <section className="flex flex-col items-center pt-16 text-center md:pt-32">
        <h1 className="text-display-sm font-bold text-site-fg md:text-display">
          <Phrases phrases={text.title} />
        </h1>
        <p className="mt-6 max-w-[620px] text-subhead text-site-fg-2 md:mt-10 md:text-lead">{text.lead}</p>
      </section>

      <section data-want className="mx-auto mt-16 max-w-[560px] md:mt-24">
        {sent ? (
          <div className="flex flex-col items-center py-10 text-center">
            <p role="status" className="text-hero-sm font-bold text-site-fg md:text-hero">
              {copy.soon.want.thanks}
            </p>
            <button type="button" onClick={() => setSent(false)} className="mt-8 inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg hover:underline">
              {text.again}
            </button>
          </div>
        ) : (
          <>
            <WantForm onSent={() => setSent(true)} />
            <p data-make-note className="mt-6 text-center text-small text-site-fg-2">
              {text.note}
            </p>
          </>
        )}
      </section>
    </div>
  );
}
