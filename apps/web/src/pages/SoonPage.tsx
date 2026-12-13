import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { WantForm } from '../components/WantForm';
import { useCopy } from '../hooks/useCopy';

/**
 * 準備中のページ（SOON001）。SITE_MODE が soon のとき、運営でない人に出す /。文と欄だけで、絵は使わない。
 * 上から、題、説明、欲しい物の欄（主な動作はこの1つ）、小さなお知らせ。
 */
export function SoonPage() {
  const copy = useCopy();
  const text = copy.soon;
  const [sent, setSent] = useState(false);
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  return (
    <div className="mx-auto max-w-[980px]">
      <section className="flex flex-col items-center pt-16 text-center md:pt-32">
        <h1 className="text-display-sm font-bold text-site-fg md:text-display">
          {text.title.map((phrase) => (
            <span key={phrase} className="inline-block">
              {phrase}
            </span>
          ))}
        </h1>
        <p className="mt-6 max-w-[620px] text-subhead text-site-fg-2 md:mt-10 md:text-lead">{text.lead}</p>
        <p className="mt-4 max-w-[620px] text-subhead font-semibold text-site-fg md:text-lead">{text.freedom}</p>
      </section>

      <section data-want className="mx-auto mt-28 max-w-[560px] text-center md:mt-48">
        {sent ? (
          <p role="status" className="py-10 text-hero-sm font-bold text-site-fg md:text-hero">
            {text.want.thanks}
          </p>
        ) : (
          <>
            <h2 className="text-title font-bold text-site-fg md:text-hero-sm">{text.want.heading}</h2>
            <div className="mt-10 md:mt-14">
              <WantForm bulk onSent={() => setSent(true)} />
            </div>
          </>
        )}
      </section>

      <p data-soon-notice className="mx-auto mt-28 max-w-[560px] text-center text-small text-site-fg-2 md:mt-40">
        {text.notice}{' '}
        <Link to="/account" className="underline hover:text-site-fg">
          {text.accountLink}
        </Link>
      </p>
    </div>
  );
}
