// LIGHT001：準備中の形のサーバー。運営でない人は準備中の形の JS だけ、運営は中の形の JS だけを読む。言語の文字も、今の言語の分だけ。
import { expect, test } from '@playwright/test';
import { hydrated, laterFilesOf, loadedFrom, openCounting } from './preload-helpers';
import { keepLocal, signInOperator } from './soon-helpers';

test.beforeEach(async ({ page }) => {
  await keepLocal(page);
});

test('準備中のページ：準備中の形と日本語の分だけを読む。ほかの形と英語の文字は読まない', async ({ page }) => {
  const { html, scripts, errors, reactAtLoad } = await openCounting(page, '/');
  const later = laterFilesOf(html);
  expect(loadedFrom(later, 'SoonSite')).toHaveLength(1);
  expect(loadedFrom(scripts, 'SoonSite')).toHaveLength(1);
  expect(loadedFrom(later, 'copy')).toHaveLength(1);
  expect(loadedFrom(scripts, 'copy')).toHaveLength(1);
  for (const other of ['OpenSite', 'InsideSite', 'copy.en']) {
    expect(loadedFrom(later, other), other).toEqual([]);
    expect(loadedFrom(scripts, other), other).toEqual([]);
  }
  await hydrated(page);
  expect(reactAtLoad, 'load の時に React が載り始めている').toBe(true);
  expect(errors).toEqual([]);
});

test('準備中のページの英語：英語の文字だけを読む', async ({ page }) => {
  const { html, scripts, errors, reactAtLoad } = await openCounting(page, '/en');
  const later = laterFilesOf(html);
  expect(loadedFrom(later, 'copy.en')).toHaveLength(1);
  expect(loadedFrom(scripts, 'copy.en')).toHaveLength(1);
  for (const other of ['copy', 'OpenSite', 'InsideSite']) {
    expect(loadedFrom(later, other), other).toEqual([]);
    expect(loadedFrom(scripts, other), other).toEqual([]);
  }
  await hydrated(page);
  expect(reactAtLoad, 'load の時に React が載り始めている').toBe(true);
  expect(errors).toEqual([]);
});

test('運営の中のページ：中の形の分だけを読む。準備中の形と今までの形の JS は読まない', async ({ page }) => {
  await signInOperator(page);
  const { html, scripts, errors, reactAtLoad } = await openCounting(page, '/welcome');
  expect(html).toContain('data-site="inside"');
  const later = laterFilesOf(html);
  expect(loadedFrom(later, 'InsideSite')).toHaveLength(1);
  expect(loadedFrom(scripts, 'InsideSite')).toHaveLength(1);
  for (const other of ['OpenSite', 'SoonSite', 'copy.en']) {
    expect(loadedFrom(later, other), other).toEqual([]);
    expect(loadedFrom(scripts, other), other).toEqual([]);
  }
  await hydrated(page);
  expect(reactAtLoad, 'load の時に React が載り始めている').toBe(true);
  expect(errors).toEqual([]);
});
