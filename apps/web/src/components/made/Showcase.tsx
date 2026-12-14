import { ArrowUpRight, Box, Image } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { useCopy } from '../../hooks/useCopy';
import { madeShapeUrl } from '../../lib/madeData';
import { ShapeViewer } from './ShapeViewer';
import { StudioImage } from './StudioImage';

const slug = 'keypad-4';
const noParts: string[] = [];

/** 欲しい物を書く場から独立した設計見本。立体の描画と形の取得は明示的な操作の後だけ。 */
export function Showcase() {
  const { made, studio, hub, landing } = useCopy().site;
  const [active, setActive] = useState(false);
  const id = useId();
  const name = made.items[slug].name;
  const poster = <StudioImage slug={slug} open sizes="(min-width: 1024px) 42vw, (max-width: 600px) 88vw, 440px" />;
  const Icon = active ? Image : Box;

  return (
    <section data-made className="showcase">
      <div className="showcase-title">
        <h2>{made.crumb}</h2>
        <Link to="/made" reloadDocument data-made-all className="studio-more">
          {hub.allShort}<span className="sr-only">（{made.crumb}）</span><ArrowUpRight aria-hidden="true" size={16} />
        </Link>
      </div>
      <div data-exhibit className="exhibit">
        <div className="exhibit-copy">
          <h3>{name}</h3>
          <div className="exhibit-actions">
            <button type="button" data-turn className="studio-chip press" aria-expanded={active} aria-controls={id} onClick={() => setActive(!active)}>
              <Icon aria-hidden="true" size={18} />{active ? studio.returnToImage : studio.inspect}
            </button>
            <Link to={`/made/${slug}`} reloadDocument className="studio-more">
              {studio.details}<ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          </div>
        </div>
        <div id={id} className="exhibit-scene">
          {active ? (
            <ShapeViewer url={madeShapeUrl(slug)} name={name} load exploded marked={noParts} onPick={() => {}} poster={poster} hint={studio.turn} />
          ) : poster}
        </div>
        <p data-render-note>{landing.made.note}</p>
      </div>
    </section>
  );
}
