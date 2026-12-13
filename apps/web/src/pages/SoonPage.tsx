import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { BAND } from '../components/SoonShell';
import { WantForm } from '../components/WantForm';
import { useCopy } from '../hooks/useCopy';
import { LEAD, Phrases, TITLE } from './site/LandingPage';

/**
 * 準備中のページ（SOON001、見た目は DESIGN001）。SITE_MODE が soon のとき、運営でない人に出す /。
 * 上から、題、1文、欲しい物の欄（主な動作はこの1つ。うすい灰色の帯に、白い入力）、小さなお知らせ。絵は使わない。
 * 地は2つだけ：題は白、欄から下は、下の帯までうすい灰色（お知らせを白い帯にすると、細い縞になるため）。
 */
export function SoonPage() {
  const copy = useCopy();
  const text = copy.soon;
  const [sent, setSent] = useState(false);
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  return (
    <div data-bands>
      <section className="flex flex-col items-center pt-16 pb-20 text-center md:pt-24 md:pb-28 xl:pt-32 xl:pb-40">
        <h1 className={TITLE}>
          <Phrases phrases={text.title} />
        </h1>
        <p className={`${LEAD} mt-6 md:mt-8`}>{text.lead}</p>
      </section>

      <section data-want className={`${BAND} bg-site-field pt-20 pb-16 [--field-ground:var(--color-site-bg)] md:pt-28 md:pb-20 xl:pt-32`}>
        <div className="mx-auto max-w-[560px] text-center">
          {sent ? (
            <div data-sent className="sheet-in flex flex-col items-center py-10">
              <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-chip bg-site-primary text-site-bg">
                <Check className="size-6" />
              </span>
              <p role="status" className="mt-6 text-hero-sm font-bold text-site-fg md:text-display-sm">
                {text.want.thanks}
              </p>
            </div>
          ) : (
            <>
              <h2 className="text-title font-bold text-site-fg md:text-hero-sm">{text.want.heading}</h2>
              <div className="mt-10 md:mt-12">
                <WantForm bulk onSent={() => setSent(true)} />
              </div>
            </>
          )}
        </div>
      </section>

      <div className={`${BAND} bg-site-field pt-8 pb-10 md:pt-12 md:pb-14`}>
        <p data-soon-notice className="mx-auto max-w-[560px] text-center text-small text-site-fg-2">
          {text.notice}{' '}
          <Link to="/account" className="underline hover:text-site-fg">
            {text.accountLink}
          </Link>
        </p>
      </div>
    </div>
  );
}
