// 今までの形（open）の道。ブラウザで動いたその場で、入口の JS へ渡す（LIGHT001。lib/arrival.ts）
import { siteArrived } from '../lib/arrival';
import { OpenSite } from '../sites/OpenSite';

siteArrived('open', OpenSite);
