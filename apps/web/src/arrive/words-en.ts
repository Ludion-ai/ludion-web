// 英語の文字。ブラウザで動いたその場で、入口の JS へ渡す（LIGHT001。lib/arrival.ts）
import { copyEn } from '../copy.en';
import { wordsArrived } from '../lib/arrival';

wordsArrived('en', copyEn);
