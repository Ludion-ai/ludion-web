import { ArrowUp } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { useCopy, useLocale } from '../hooks/useCopy';
import { useLens } from '../hooks/useLens';
import { localizedPath } from '../i18n';
import { carryWant } from '../lib/carryWant';
import { WANT_LIMITS_TEXT } from '../lib/want';

/**
 * 書きこむ所（DESIGN002）。入口（LP）とハブの主役。暗い舞台の上の、ガラスの欄。
 * 書いて送ると、「作る」の最初の段へ、書いた物を持って移る（lib/want.ts の carryWant。URL には入れない）。
 * 空のまま押しても「作る」へ移る。スクリプトが動かない所では、ふつうのフォームとして「作る」へ移る（書いた物は持っていかない）。
 */
export function Composer({ className = '' }: { className?: string }) {
  const copy = useCopy();
  const locale = useLocale();
  const id = useId();
  const text = copy.site.landing;
  const [value, setValue] = useState('');
  const action = localizedPath(locale, '/make');
  // ふちで、うしろの光と絵が曲がって見える（効くブラウザだけ。lib/lens.ts）
  const form = useRef<HTMLFormElement>(null);
  useLens(form, { bezel: 18, scale: 40, blur: 6 });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    carryWant(value);
    window.location.assign(action);
  };

  return (
    <form ref={form} data-composer action={action} onSubmit={onSubmit} className={`glass flex h-16 items-center gap-2 rounded-chip pr-2 pl-6 outline-offset-4 outline-site-stage-fg has-[input:focus-visible]:outline-2 md:h-[72px] md:pr-3 md:pl-8 ${className}`}>
      <label htmlFor={id} className="sr-only">
        {text.composer.label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        maxLength={WANT_LIMITS_TEXT.want}
        placeholder={text.composer.placeholder}
        autoComplete="off"
        enterKeyHint="go"
        className="h-full min-w-0 flex-1 bg-transparent text-input text-site-stage-fg outline-none placeholder:text-site-stage-fg-2 md:text-lead"
      />
      <button type="submit" aria-label={text.start} className="press grid size-12 shrink-0 place-items-center rounded-full bg-site-stage-fg text-site-stage md:size-[52px]">
        <ArrowUp aria-hidden="true" size={22} strokeWidth={2.5} />
      </button>
    </form>
  );
}
