/**
 * One accent colour per company, as space-separated RGB for `rgb(r g b / a)`.
 *
 * Used for the coloured company names in the About story and for the hover
 * glow on cards that belong to a company (see .fx-glow in Layout.astro, which
 * reads --fx-rgb). Cards with no company keep the default warm orange glow.
 */
const CYAN = '100 200 255';
const RED = '255 150 150';
const RED_BRIGHT = '255 100 100';
const GREEN = '150 255 150';
const BLUE = '100 150 255';

/** Keyed by experience slug, so every card that links to a role can look it up. */
export const companyColorBySlug: Record<string, string> = {
  'octapulse-cto': CYAN,
  'pioneer-fund-venture-partner': GREEN,
  'emeritus-cmu-instructor': RED,
  'quaternion-studios': BLUE,
  'asml-robotics-intern': CYAN,
  'toyota': RED,
  'tesla-software-intern-2023': RED_BRIGHT,
  'tesla-software-intern-2022': RED_BRIGHT,
  'nvidia-cad-intern': GREEN,
};

/** Inline style that sets a card's glow colour, or undefined for the default. */
export function fxStyle(slug: string | undefined): string | undefined {
  const rgb = slug ? companyColorBySlug[slug] : undefined;
  return rgb ? `--fx-rgb: ${rgb}` : undefined;
}

/** Inline style for a coloured company name in prose. */
export function companyStyle(slug: string): string | undefined {
  const rgb = companyColorBySlug[slug];
  return rgb ? `--co: ${rgb}` : undefined;
}
