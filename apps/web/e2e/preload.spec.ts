// LIGHT001：今までの形（open）のサーバー。今までの形の JS だけを読み、準備中の形と中の形の JS は読まない。
import { expect, test } from '@playwright/test';
import { hydrated, laterFilesOf, loadedFrom, openCounting } from './preload-helpers';

test('ホーム：今までの形と日本語の分だけを読む', async ({ page }) => {
  const { html, scripts, errors, reactAtLoad } = await openCounting(page, '/');
  const later = laterFilesOf(html);
  expect(loadedFrom(later, 'OpenSite')).toHaveLength(1);
  expect(loadedFrom(scripts, 'OpenSite')).toHaveLength(1);
  for (const other of ['SoonSite', 'InsideSite', 'copy.en']) {
    expect(loadedFrom(later, other), other).toEqual([]);
    expect(loadedFrom(scripts, other), other).toEqual([]);
  }
  await hydrated(page);
  expect(reactAtLoad, 'load の時に React が載り始めている').toBe(true);
  expect(errors).toEqual([]);
});

test('ホームの英語：英語の文字を読む', async ({ page }) => {
  const { html, scripts, errors, reactAtLoad } = await openCounting(page, '/en');
  const later = laterFilesOf(html);
  expect(loadedFrom(later, 'copy.en')).toHaveLength(1);
  expect(loadedFrom(scripts, 'copy.en')).toHaveLength(1);
  for (const other of ['SoonSite', 'InsideSite']) {
    expect(loadedFrom(later, other), other).toEqual([]);
    expect(loadedFrom(scripts, other), other).toEqual([]);
  }
  await hydrated(page);
  expect(reactAtLoad, 'load の時に React が載り始めている').toBe(true);
  expect(errors).toEqual([]);
});
