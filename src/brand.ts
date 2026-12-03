/**
 * Official CivicTech brand assets.
 *
 * The SVGs are imported straight from the repository-level `branding/` folder,
 * which is the single source of truth for the identity. Vite fingerprints them
 * at build time, so replacing a file in `branding/` updates the site on the next
 * build with correct cache-busting.
 *
 * Assets that need stable, well-known URLs (favicon, Apple touch icon, PWA
 * manifest icons) live in `public/` and are generated from
 * `branding/civictech_civictech-favicon.png` — see README › Brand assets.
 */
import logoOnDark from '../branding/civictech_civictech-logo-dark-bacground.svg';
import logoOnLight from '../branding/civictech_civictech-logo-light-bacground.svg';

/** Intrinsic proportions of the horizontal wordmark (SVG viewBox 1490.08 × 287.32). */
const LOGO_RATIO = 1490.08 / 287.32;

const REPO_URL = 'https://github.com/bettergovph/civictech-ph';

export const BRAND = {
  name: 'CivicTech',
  parent: 'BetterGov.ph',
  parentUrl: 'https://bettergov.ph',
  repoUrl: REPO_URL,
  logoOnLight,
  logoOnDark,
} as const;

/** BetterGov.ph social profiles, in the order the footer shows them. */
export const SOCIAL_LINKS = [
  { id: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/company/bettergovph/' },
  { id: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/bettergovph' },
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/bettergovph' },
] as const;

export type SocialId = (typeof SOCIAL_LINKS)[number]['id'];

/** Licenses named in the footer: MIT for source code, CC BY 4.0 for published content. */
export const LICENSES = {
  code: { label: 'MIT', url: `${REPO_URL}/blob/main/LICENSE` },
  content: { label: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
} as const;

/** Width that preserves the wordmark's aspect ratio for a given rendered height. */
export function logoWidthFor(height: number): number {
  return Math.round(height * LOGO_RATIO);
}
