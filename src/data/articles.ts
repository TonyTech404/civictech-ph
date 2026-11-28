import type { Localized } from './i18n';

export type CategorySlug =
  | 'open-data'
  | 'budget'
  | 'elections'
  | 'policy'
  | 'digital-services'
  | 'tools'
  | 'opinion'
  | 'community'
  | 'videos'
  | 'events';

export const ARTICLE_SUBCATEGORIES: CategorySlug[] = [
  'open-data',
  'budget',
  'elections',
  'policy',
  'digital-services',
  'tools',
  'opinion',
  'community',
];

export const TOP_NAV_CATEGORIES: CategorySlug[] = [
  'videos',
  'events',
];

export interface CategoryMeta {
  slug: CategorySlug;
  label: Localized;
  description: Localized;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    slug: 'open-data',
    label: { en: 'Open Data', fil: 'Bukas na Datos' },
    description: {
      en: 'Public datasets, machine-readable records, and volunteer data pipelines across the Philippines.',
      fil: 'Mga pampublikong dataset, rekord na madaling basahin ng makina, at mga proyektong datos ng boluntaryo.',
    },
  },
  {
    slug: 'budget',
    label: { en: 'Budget', fil: 'Badyet' },
    description: {
      en: 'Tracking the General Appropriations Act, bicam insertions, and local public spending.',
      fil: 'Pagsubaybay sa General Appropriations Act, mga pagbabago sa bicam, at lokal na paggastos ng pondo.',
    },
  },
  {
    slug: 'elections',
    label: { en: 'Elections', fil: 'Halalan' },
    description: {
      en: 'Election transparency, canvassing dashboards, campaign finance, and citizen monitoring.',
      fil: 'Transparency sa halalan, dashboard ng canvassing, pondo sa kampanya, at pagbabantay ng mamamayan.',
    },
  },
  {
    slug: 'policy',
    label: { en: 'Policy', fil: 'Patakaran' },
    description: {
      en: 'Freedom of Information, digital governance policy, and legislative analysis.',
      fil: 'Freedom of Information, patakaran sa digital na pamamahala, at pagsusuri ng mga batas.',
    },
  },
  {
    slug: 'digital-services',
    label: { en: 'Digital Services', fil: 'Serbisyong Digital' },
    description: {
      en: 'Evaluating .gov.ph portals, mobile accessibility, digital ID, and e-government.',
      fil: 'Pagsusuri sa mga .gov.ph portal, access sa mobile, digital ID, at e-government.',
    },
  },
  {
    slug: 'tools',
    label: { en: 'Tools', fil: 'Mga Kasangkapan' },
    description: {
      en: 'Guides, field manuals, and practical civic technology tools built for everyday citizens.',
      fil: 'Mga gabay, manwal, at praktikal na kasangkapang civic tech para sa pang-araw-araw na mamamayan.',
    },
  },
  {
    slug: 'opinion',
    label: { en: 'Opinion', fil: 'Opinyon' },
    description: {
      en: 'Essays and commentary from civic technologists, researchers, and public-interest builders.',
      fil: 'Mga sanaysay at komentaryo mula sa mga civic technologist, mananaliksik, at tagapagtaguyod.',
    },
  },
  {
    slug: 'community',
    label: { en: 'Community', fil: 'Komunidad' },
    description: {
      en: 'Stories from barangays, volunteer hackathons, and grassroots transparency movements.',
      fil: 'Mga kuwento mula sa barangay, hackathon ng mga boluntaryo, at kilusang pangkomunidad.',
    },
  },
  {
    slug: 'videos',
    label: { en: 'Videos', fil: 'Mga Video' },
    description: {
      en: 'Explainers, interviews, civic tech demos, and recorded public forums.',
      fil: 'Mga paliwanag, panayam, demo ng civic tech, at mga nakarekord na pampublikong talakayan.',
    },
  },
  {
    slug: 'events',
    label: { en: 'Events', fil: 'Mga Kaganapan' },
    description: {
      en: 'Upcoming civic hackathons, open-data workshops, and public-interest community gatherings.',
      fil: 'Mga nalalapit na civic hackathon, workshop sa bukas na datos, at pagtitipon ng komunidad.',
    },
  },
];

export interface ArticleItem {
  slug: string;
  category: CategorySlug;
  kicker: Localized;
  title: Localized;
  deck: Localized;
  author: Localized;
  date: Localized;
  readTime: Localized;
  photoLabel: Localized;
  body: Localized<string[]>;
  quote?: {
    text: Localized;
    source: Localized;
  };
}

export const ARTICLES: ArticleItem[] = [];

export const ARTICLE_PHOTOS: Record<string, string> = {};

export function getArticlePhoto(slug: string): string {
  return ARTICLE_PHOTOS[slug] ?? '/images/congress-session.jpg';
}

export function getArticleBySlug(slug: string): ArticleItem | undefined {
  return ARTICLES.find((a) => a.slug === slug);
}

export function getCategoryBySlug(slug: string): CategoryMeta | undefined {
  return CATEGORIES.find((c) => c.slug === slug);
}
