// DESIGN001 の画面のスクリーンショット。ふだんの npm test では撮らない。
// 撮る：LD_SHOTS_DIR=<内部の置き場の docs/screens> npx playwright test --project=soon --project=soonb e2e/shots-design
// 案 B は shots-design-b.soonb.spec.ts（同じ中身を、案 B のサーバーで流す）

import { designShots } from './design-shots';

designShots('a');
