/** Ludion の印（3本の線。コードで描く）。名前の横に置く飾りなので、読み上げない。 */
export function LudionMark({ size = 28 }: { size?: 24 | 28 }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="3.4">
      <path d="M11 3 4 18Q0 28 12 28H25M17 3 10 18Q8 22 13 22H28M23 3 17 16H31" />
    </svg>
  );
}
