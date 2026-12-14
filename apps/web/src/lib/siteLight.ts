/**
 * 新しいサイト（<html data-site>）は、この回はライトだけ（DESIGN001）。
 * 色は index.css が戻す。ここは、index.html のスクリプトが付けた印（data-theme）とアドレスバーの色を、ライトに戻す。
 */
export function keepLight(): void {
  const root = document.documentElement;
  if (!root.hasAttribute('data-site')) return;
  root.setAttribute('data-theme', 'light');
  const ground = getComputedStyle(root).getPropertyValue('--color-site-bg').trim();
  if (ground) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ground);
}
