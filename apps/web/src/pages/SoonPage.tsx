import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { BAND, UNDER_BAR } from '../components/SoonShell';
import { Stage } from '../components/Stage';
import { WantForm } from '../components/WantForm';
import { useCopy } from '../hooks/useCopy';
import { LEAD, Phrases, STAGE_TITLE } from './site/LandingPage';

/**
 * 準備中のページ（SOON001、見た目は DESIGN002）。SITE_MODE が soon のとき、運営でない人に出す /。
 * 上は暗い舞台に、題と1文。その下の端に、欲しい物の欄の白い紙が重なる（主な動作はこの1つ）。下に小さなお知らせ。絵は使わない。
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
      <Stage data-soon-top className={`${BAND} ${UNDER_BAR} flex flex-col items-center pb-44 text-center md:pb-56`}>
        <h1 className={STAGE_TITLE}>
          <Phrases phrases={text.title} />
        </h1>
        <p className={`${LEAD} mt-5 text-site-stage-fg-2 md:mt-7`}>{text.lead}</p>
      </Stage>

      <section data-want className={`${BAND} bg-site-field pb-10 md:pb-14`}>
        <div className="relative z-10 mx-auto -mt-28 max-w-[680px] rounded-picture bg-site-bg px-6 py-10 text-center shadow-float md:-mt-36 md:px-14 md:py-14">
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
              <div className="mt-8 md:mt-10">
                <WantForm bulk onSent={() => setSent(true)} />
              </div>
            </>
          )}
        </div>
        <p data-soon-notice className="mx-auto mt-10 max-w-[560px] text-center text-small text-site-fg-2 md:mt-14">
          {text.notice}{' '}
          <Link to="/account" className="underline hover:text-site-fg">
            {text.accountLink}
          </Link>
        </p>
      </section>
    </div>
  );
}
