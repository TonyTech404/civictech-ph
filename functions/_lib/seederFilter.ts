import type { StoryArticle, StorySummary } from './newsDesk/biasd';

export const CIVICTECH_CATEGORIES = [
  'open-data',
  'budget',
  'elections',
  'policy',
  'digital-services',
  'tools',
  'opinion',
  'community',
  'videos',
  'events',
] as const;

export type CivicTechCategory = (typeof CIVICTECH_CATEGORIES)[number];

export interface SeederTopicMatch {
  storyId: string;
  headline: string;
  biasdCategory: string;
  outlets: string[];
  outletCount: number;
  lastSeenAt: string;
  entities: string[];
  category: CivicTechCategory;
  matchedCategories: CivicTechCategory[];
  score: number;
  reasons: string[];
  articles?: StoryArticle[];
}

export type SeederEvaluation =
  | { accepted: true; match: SeederTopicMatch }
  | { accepted: false; rejectionReason: string };

/** biasd.news category codes that are never aligned with CivicTech PH. */
const BLOCKED_BIASD_CATEGORIES = new Set([
  'sports',
  'entertainment',
  'showbiz',
  'lifestyle',
  'crime',
  'world',
  'weather',
  'celebrity',
  'gaming',
  'food',
  'travel',
  'horoscope',
  'obituary',
]);

/** Explicit civic-tech / open-data disaster-tool terms that can override routine weather/disaster rejection. */
const DISASTER_CIVICTECH_OVERRIDE_RE =
  /\b(project noah|hazardhunter|open data|early warning (?:system|app|portal|platform)|disaster (?:tracker|dashboard|map|portal)|geoportal)\b/i;

const HARD_BLOCK_RULES: ReadonlyArray<{ label: string; pattern: RegExp; allowDisasterToolOverride?: boolean }> = [
  {
    label: 'crime/police blotter/accident',
    pattern:
      /\b(murder|homicide|robbery|holdup|hold-up|buy-bust|shabu|marijuana|illegal drugs|rape|sexual assault|stabbed|shot dead|gunned down|ambush|carnapping|kidnap(?:ping|ped)?|smuggl(?:ing|ed)|vehicular accident|road crash|hit-and-run|fire hits|nasawi|patay sa|arestado|nahuli|droga|huli sa|sunog sa|aksidente|riding-in-tandem)\b/i,
  },
  {
    label: 'sports/esports',
    pattern:
      /\b(uaap|ncaa|pba|pvl|gilas|nba|wnba|fifa|olympics|paralympics|volleyball|basketball|boxing|billiards|badminton|tennis|football|soccer|championship|semifinals|quarterfinals|playoffs|gold medal|silver medal|bronze medal|grand slam|esports|mpl|valorant|dota|mobile legends|batang pinoy|palarong pambansa|all-star)\b/i,
  },
  {
    label: 'showbiz/celebrity/lifestyle',
    pattern:
      /\b(showbiz|teleserye|box office|concert|album release|miss universe|binibining pilipinas|pageant|loveteam|actress|actor|celebrity|kapuso|kapamilya|kapatid|eat bulaga|it's showtime|pinoy big brother|netizen|viral video|influencer|vlogger|recipe|horoscope|zodiac|fashion week)\b/i,
  },
  {
    label: 'routine weather/quake bulletin',
    pattern:
      /\b(low pressure area|lpa|tropical depression|tropical storm|typhoon|super typhoon|signal no\.?|habagat|amihan|northeast monsoon|southwest monsoon|thunderstorm advisory|rainfall advisory|magnitude \d|aftershock|phivolcs|alert level \d)\b/i,
    allowDisasterToolOverride: true,
  },
  {
    label: 'foreign politics/entertainment',
    pattern:
      /\b(trump|biden|harris|putin|zelensky|ukraine|gaza|israel|hamas|iran|taiwan strait|white house|pentagon|premier league|champions league|eurovision|oscar|grammy|emmy)\b/i,
  },
  {
    label: 'partisan personality drama/polls/markets/gadgets',
    pattern:
      /\b(impeachment|endorsement|senatorial bet|presidential bet|vice presidential|pulse asia|sws survey|octa research|approval rating|trust rating|word war|psei|stock market|wall street|peso hits|forex|quarterly earnings|iphone|samsung galaxy|xiaomi|oppo|vivo|macbook|ps5|nintendo switch|bitcoin|cryptocurrency|memecoin)\b/i,
  },
  {
    label: 'consumer promo/sale',
    pattern: /\b(giveaway|raffle|seat sale|promo fare|flash sale)\b/i,
  },
];

interface SignalRule {
  label: string;
  weight: number;
  pattern: RegExp;
}

/**
 * Category rules grounded in CivicTech PH's 10 categories (src/data/articles.ts).
 * Strong anchors carry weight 3; supporting domain context carries weight 2 or 1.
 */
const CATEGORY_RULES: Record<CivicTechCategory, ReadonlyArray<SignalRule>> = {
  'open-data': [
    { label: 'open data', weight: 3, pattern: /\b(open data|opendata\.gov\.ph|machine-readable|public dataset|open contracting)\b/i },
    { label: 'eFOI / public records', weight: 3, pattern: /\b(efoi|public records|saln|transparency portal|geoportal)\b/i },
    { label: 'PSA / census / data portal', weight: 3, pattern: /\b(psa|philippine statistics authority|project noah)\b.*\b(data|dataset|portal|census|records|dashboard)\b/i },
    { label: 'disclosure / dataset', weight: 2, pattern: /\b(dataset|data portal|public disclosure|open records|data pipeline|transparency dashboard)\b/i },
  ],
  budget: [
    { label: 'GAA / bicam / national budget', weight: 3, pattern: /\b(general appropriations|gaa|bicam|bicameral|budget insertions?|20\d{2}\s+budget|budget talks|unprogrammed funds|national budget|confidential funds|intelligence funds|pork barrel)\b/i },
    { label: 'badyet / budget insertions', weight: 3, pattern: /\b(badyet|budget)\b.*\b(insertions?|kamara|senado|kongreso|lawmakers|allocations?)\b/i },
    { label: 'COA / DBM / PhilGEPS', weight: 3, pattern: /\b(philgeps|commission on audit|coa|dbm|department of budget)\b.*\b(audit|budget|report|flag|findings|procurement|bidding|allotment|release|disallow)/i },
    { label: 'procurement / public spending', weight: 3, pattern: /\b(public spending|ghost project|national tax allotment|local budget|procurement transparency|government procurement)\b/i },
    { label: 'audit / bidding', weight: 2, pattern: /\b(coa audit|public bidding|government contract|budget transparency|dpwh.*(?:audit|bidding|ghost))\b/i },
  ],
  elections: [
    { label: 'Comelec / AES / VCM', weight: 3, pattern: /\b(comelec|automated election|vote counting|vcm|miru|election returns|transparency server|internet voting)\b/i },
    { label: 'election watchdogs / campaign finance', weight: 3, pattern: /\b(ppcrv|namfrel|kontra daya|campaign finance|soces|statement of contributions)\b/i },
    { label: 'canvassing / voter system', weight: 2, pattern: /\b(canvassing|precinct.*(?:count|finder|map|audit)|voter registration.*(?:online|system|portal|data)|election transparency)\b/i },
  ],
  policy: [
    { label: 'FOI / E-Governance / Data Privacy', weight: 3, pattern: /\b(foi bill|freedom of information|e-governance act|e-gov act|data privacy|national privacy commission|konektadong pinoy|open access in data transmission)\b/i },
    { label: 'ARTA / digital governance law', weight: 3, pattern: /\b(anti-red tape|arta|ease of doing business|sim registration|ai governance|whistleblower.*(?:bill|act|protection))\b/i },
    { label: 'cybersecurity / digital policy', weight: 2, pattern: /\b(cybersecurity|digital governance|digitalization)\b.*\b(bill|law|act|policy|executive order|irr|regulation|senate|congress)\b/i },
  ],
  'digital-services': [
    { label: 'eGovPH / PhilSys / .gov.ph', weight: 3, pattern: /\b(egovph|egov ph|egov app|e-gov|\.gov\.ph|philsys|national id|ephilid|digital id|e-travel|etravel|unified\s+911)\b/i },
    { label: 'agency digital portals', weight: 3, pattern: /\b(ltms|ebpls|ebirforms|orus|free wi-fi for all|passport appointment|online permit)\b/i },
    { label: 'DICT / gov portal service', weight: 3, pattern: /\b(dict|department of information and communications technology|lto|dfa|bir|sss|philhealth|pag-ibig)\b.*\b(portal|app|online|outage|digital|e-gov|system|service)\b/i },
    { label: 'e-government digitalization', weight: 2, pattern: /\b(e-government|government digitalization|digital public service|gov portal)\b/i },
  ],
  tools: [
    { label: 'civic tech / open source', weight: 3, pattern: /\b(civic tech|civic-tech|open source|open-source|github)\b/i },
    { label: 'tracker / civic app', weight: 3, pattern: /\b(budget tracker|bill tracker|hazardhunter|project noah)\b/i },
    { label: 'crowdsourced / watchdog platform', weight: 3, pattern: /\b(crowdsourced|citizen report|watchdog|fact-check)\b.*\b(app|tool|platform|tracker|database|map|dashboard)\b/i },
    { label: 'field manual / digital guide', weight: 2, pattern: /\b(field manual|transparency tool|citizen dashboard)\b/i },
  ],
  community: [
    { label: 'BetterGov / PH-OGP / civic coalition', weight: 3, pattern: /\b(bettergov|open government partnership|ph-ogp|seal of good local governance|sglg|people'?s budget coalition|open bicam task force)\b/i },
    { label: 'grassroots / barangay transparency', weight: 2, pattern: /\b(barangay|lgu|civil society|volunteer|grassroots)\b.*\b(transparency|open data|digital|budget|watchdog|accountability)\b/i },
  ],
  opinion: [
    { label: 'opinion / commentary format', weight: 2, pattern: /\b(opinion|editorial|commentary|analysis|column|essay|op-ed)\b/i },
  ],
  videos: [
    { label: 'video / webinar / recorded forum', weight: 2, pattern: /\b(webinar|livestream|recorded|podcast|video|explainer|demo|public forum)\b/i },
  ],
  events: [
    { label: 'hackathon / workshop / consultation', weight: 2, pattern: /\b(hackathon|workshop|summit|public consultation|open data day|town hall|meetup|civic.*conference)\b/i },
  ],
};

/** Format-only categories must NEVER pass without a real civic-tech/governance anchor. */
const FORMAT_ONLY_CATEGORIES = new Set<CivicTechCategory>(['opinion', 'videos', 'events']);

/** Philippine public-sector, civic, or local institutional anchor required for ALL stories. */
const PH_CIVIC_ANCHOR_RE =
  /\b(philippines|philippine|pinoy|pilipinas|manila|quezon city|makati|pasay|pasig|cebu|davao|iloilo|baguio|picc|malacanang|malacañang|gov\.ph|dict|coa|dbm|comelec|psa|npc|arta|dilg|dpwh|doh|deped|dswd|dotr|bir|sss|gsis|pag-ibig|philhealth|congress|senate|kamara|senado|kongreso|lawmakers|bicam|bicameral|gaa|lgu|barangay|philgeps|philsys|egovph|egov|efoi|konektadong pinoy|unified\s+911|bettergov|pcij|rappler|inquirer|philstar|gma news|abs-cbn|one news|manila bulletin|manila times|businessworld|vera files|badyet|ayuda|maifip|tupad|aics|sglg|ppcrv|namfrel|kontra daya|project noah|hazardhunter|bisto|miru)\b/i;

const FOREIGN_COUNTRY_RE =
  /\b(united states|u\.s\.|britain|uk\b|london|canada|ottawa|australia|canberra|japan|tokyo|china|beijing|india|new delhi|singapore|malaysia|kuala lumpur|indonesia|jakarta|thailand|bangkok|vietnam|hanoi|south korea|seoul|france|paris|germany|berlin|finland|sweden|norway|european union|brussels|nairobi|kenya|nigeria|brazil)\b/i;

export function evaluateStoryForSeeder(story: StorySummary): SeederEvaluation {
  const biasdCat = (story.category || '').trim().toLowerCase();
  if (biasdCat && BLOCKED_BIASD_CATEGORIES.has(biasdCat)) {
    return { accepted: false, rejectionReason: `blocked biasd.news category: ${biasdCat}` };
  }

  const entityText = (story.entities ?? []).join(' ');
  const text = `${story.headline} ${entityText}`.trim();

  for (const rule of HARD_BLOCK_RULES) {
    if (rule.pattern.test(text)) {
      if (rule.allowDisasterToolOverride && DISASTER_CIVICTECH_OVERRIDE_RE.test(text)) {
        continue;
      }
      return { accepted: false, rejectionReason: `blocked by ${rule.label}` };
    }
  }

  // Strictly Philippines-only: reject foreign-country topics unless explicitly tied to the Philippines.
  if (FOREIGN_COUNTRY_RE.test(text) && !/\b(philippines|philippine|pinoy|pilipinas)\b/i.test(text)) {
    return { accepted: false, rejectionReason: 'blocked non-Philippine topic' };
  }

  const categoryScores = new Map<CivicTechCategory, { score: number; labels: string[] }>();
  let totalCoreScore = 0;

  for (const cat of CIVICTECH_CATEGORIES) {
    let score = 0;
    const labels: string[] = [];
    for (const rule of CATEGORY_RULES[cat]) {
      if (rule.pattern.test(text)) {
        score += rule.weight;
        labels.push(rule.label);
      }
    }
    if (score > 0) {
      categoryScores.set(cat, { score, labels });
      if (!FORMAT_ONLY_CATEGORIES.has(cat)) {
        totalCoreScore += score;
      }
    }
  }

  // Strict threshold: must have >= 3 score across core categories AND a Philippine anchor.
  if (totalCoreScore < 3) {
    return { accepted: false, rejectionReason: 'insufficient CivicTech PH domain relevance' };
  }
  if (!PH_CIVIC_ANCHOR_RE.test(text)) {
    return { accepted: false, rejectionReason: 'missing Philippine civic/public-sector anchor' };
  }

  // Determine primary category:
  // Prefer format category (videos/events/opinion) if it matched alongside a core civic anchor,
  // otherwise pick the highest-scoring core category.
  const coreEntries = [...categoryScores.entries()]
    .filter(([cat]) => !FORMAT_ONLY_CATEGORIES.has(cat))
    .sort((a, b) => b[1].score - a[1].score);

  const formatEntries = [...categoryScores.entries()]
    .filter(([cat]) => FORMAT_ONLY_CATEGORIES.has(cat))
    .sort((a, b) => b[1].score - a[1].score);

  const primaryCategory = formatEntries.length > 0 ? formatEntries[0][0] : coreEntries[0][0];
  const matchedCategories = [...categoryScores.entries()]
    .sort((a, b) => b[1].score - a[1].score)
    .map(([cat]) => cat);

  const totalScore = [...categoryScores.values()].reduce((sum, v) => sum + v.score, 0);
  const reasons = [...categoryScores.entries()]
    .sort((a, b) => b[1].score - a[1].score)
    .map(([cat, v]) => `${cat}: ${v.labels.join(', ')}`);

  const inlineArticles = (story as StorySummary & { articles?: StoryArticle[] }).articles;

  return {
    accepted: true,
    match: {
      storyId: story.storyId,
      headline: story.headline,
      biasdCategory: biasdCat || 'uncategorized',
      outlets: story.outlets,
      outletCount: story.outletCount,
      lastSeenAt: story.lastSeenAt,
      entities: story.entities ?? [],
      category: primaryCategory,
      matchedCategories,
      score: totalScore,
      reasons,
      ...(Array.isArray(inlineArticles) && inlineArticles.length > 0 ? { articles: inlineArticles } : {}),
    },
  };
}

export interface SeederFilterResult {
  topics: SeederTopicMatch[];
  scannedCount: number;
  rejectedCount: number;
}

export function filterStoriesForSeeder(
  stories: StorySummary[],
  categoryFilter?: CivicTechCategory | 'all'
): SeederFilterResult {
  const topics: SeederTopicMatch[] = [];
  let rejectedCount = 0;

  for (const story of stories) {
    const result = evaluateStoryForSeeder(story);
    if (!result.accepted) {
      rejectedCount++;
      continue;
    }
    if (
      categoryFilter &&
      categoryFilter !== 'all' &&
      !result.match.matchedCategories.includes(categoryFilter)
    ) {
      continue;
    }
    topics.push(result.match);
  }

  topics.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt);
  });

  return {
    topics,
    scannedCount: stories.length,
    rejectedCount,
  };
}
