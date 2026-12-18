// 題の句（入口、ハブ、作る、作られた物、商品、準備中のページ）。準備中のページが、入口のページの部品を読まずに済むように、別のモジュールに置く（LIGHT001）

/**
 * 句の切れ目でだけ折り返す題。
 * 句の終わりの空白（英語）は、句の外に出す。句の中に置くと、行の中でも消えて、次の句とくっつくため。
 * rise：句ごとに、下からせり上がって現れる（DESIGN006。入口、ハブ、作るの問い）。句の外の枠で切るので、字は薄くしない。
 * 準備中のページは rise を付けない（見た目を変えない）。
 */
export function Phrases({ phrases, rise = false }: { phrases: readonly string[]; rise?: boolean }) {
  return (
    <>
      {phrases.map((phrase) => [
        rise ? (
          <span key={phrase} className="rise">
            <span>{phrase.trimEnd()}</span>
          </span>
        ) : (
          <span key={phrase} className="inline-block">
            {phrase.trimEnd()}
          </span>
        ),
        phrase.endsWith(' ') ? ' ' : null,
      ])}
    </>
  );
}

/** 準備中のページで使う題と説明の幅。 */
export const STAGE_TITLE = 'text-display-sm font-bold md:text-hero lg:text-display xl:text-mega';
export const LEAD = 'max-w-[35em] text-read md:text-lead';
