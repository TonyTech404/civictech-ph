import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, type CategorySlug } from '../data/articles';
import type { Lang } from '../data/i18n';
import { parseVideoEmbed } from '../data/videoEmbed';

export interface FrontPageArticle {
  slug: string;
  category: CategorySlug;
  kicker_en: string;
  title_en: string;
  deck_en: string;
  body_en?: string;
  author_name: string;
  photo_url?: string;
  event_url?: string;
  status: string;
  is_featured?: number;
  created_at: string;
}

interface FrontPageGeneratorModalProps {
  lang: Lang;
  articles: FrontPageArticle[];
  onClose: () => void;
}

const ACCENT = '#0A44BD';
const CANVAS_W = 1200;
const CANVAS_H = 1500;
const PAPER_X = 62;
const PAPER_Y = 44;
const PAPER_W = 1016;
const PAPER_H = 1412;

function stripMarkdown(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapAllLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const MINOR_HEADLINE_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'if', 'in', 'into',
  'nor', 'of', 'on', 'or', 'per', 'the', 'to', 'via', 'vs', 'with',
]);

const ACRONYM_MAP: Record<string, string> = {
  bicam: 'Bicam',
  ph: 'PH',
  doh: 'DOH',
  dpwh: 'DPWH',
  dbm: 'DBM',
  dict: 'DICT',
  dotr: 'DOTr',
  dswd: 'DSWD',
  deped: 'DepEd',
  philhealth: 'PhilHealth',
  lgu: 'LGU',
  lgus: 'LGUs',
  cso: 'CSO',
  csos: 'CSOs',
  ngo: 'NGO',
  ngos: 'NGOs',
  picc: 'PICC',
  pbc: 'PBC',
  coa: 'COA',
  ogp: 'OGP',
  foi: 'FOI',
  ai: 'AI',
  op: 'OP',
  ovp: 'OVP',
  nep: 'NEP',
  gab: 'GAB',
  gaa: 'GAA',
  map: 'MAP',
  maifip: 'MAIFIP',
  nfa: 'NFA',
  up: 'UP',
};

function formatBroadsheetHeadline(raw: string): string {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  return words
    .map((word, idx) => {
      const m = word.match(/^([^A-Za-z0-9₱]*)(.*?)([^A-Za-z0-9]*)$/);
      if (!m) return word;
      const [, leadPunct, core, trailPunct] = m;
      if (!core) return word;
      const lower = core.toLowerCase();
      if (ACRONYM_MAP[lower]) {
        return `${leadPunct}${ACRONYM_MAP[lower]}${trailPunct}`;
      }
      const isFirstOrLast = idx === 0 || idx === words.length - 1;
      if (!isFirstOrLast && MINOR_HEADLINE_WORDS.has(lower)) {
        return `${leadPunct}${lower}${trailPunct}`;
      }
      // Preserve intentional mixed/uppercase tokens (e.g. ₱40.3B, 7.2-km, eGovPH, 2027)
      if (/[0-9₱]/.test(core) || (/[A-Z]/.test(core.slice(1)) && /[a-z]/.test(core))) {
        return word;
      }
      if (core.includes('-')) {
        const parts = core.split('-').map((p, pIdx) => {
          const pl = p.toLowerCase();
          if (ACRONYM_MAP[pl]) return ACRONYM_MAP[pl];
          if (pIdx > 0 && MINOR_HEADLINE_WORDS.has(pl)) return pl;
          if (/^[0-9]+$/.test(p) || p === 'km') return p;
          return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
        });
        return `${leadPunct}${parts.join('-')}${trailPunct}`;
      }
      return `${leadPunct}${core.charAt(0).toUpperCase()}${core.slice(1)}${trailPunct}`;
    })
    .join(' ');
}

const JUMP_LINE_TEXT = 'Full story at civictech.ph';

function trimLinesToSentenceBoundary(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  hasOverflow: boolean,
  maxWidth: number,
  fontPx: number,
  withJumpLine: boolean
): { lines: string[]; jumpOnLastLine: boolean } {
  if (!hasOverflow || lines.length === 0) {
    return { lines, jumpOnLastLine: false };
  }

  const words = lines.join(' ').split(/\s+/).filter(Boolean);
  const minKeep = Math.max(5, Math.floor(words.length * 0.4));
  let cutIdx = -1;
  for (let i = words.length - 1; i >= minKeep; i--) {
    const w = words[i];
    if (/[.!?]["”’)]?$/.test(w) && !/^(Mr|Mrs|Ms|Dr|No|St|Sen|Rep|Jan|Feb|Mar|Apr|Aug|Sept|Oct|Nov|Dec)\.$/i.test(w)) {
      cutIdx = i;
      break;
    }
  }

  let trimmedWords = cutIdx >= 0 ? words.slice(0, cutIdx + 1) : words.slice();
  if (cutIdx < 0) {
    // No sentence boundary in range — trim trailing incomplete word(s) cleanly with ellipsis
    if (trimmedWords.length > 3) trimmedWords.pop();
    trimmedWords[trimmedWords.length - 1] = `${trimmedWords[trimmedWords.length - 1].replace(/[,:;—–-]+$/, '')}…`;
  }

  ctx.font = `400 ${fontPx}px Georgia, "Times New Roman", serif`;
  let rewrapped = wrapAllLines(ctx, trimmedWords.join(' '), maxWidth);
  if (rewrapped.length > lines.length) {
    rewrapped = rewrapped.slice(0, lines.length);
  }

  if (!withJumpLine || rewrapped.length === 0) {
    return { lines: rewrapped, jumpOnLastLine: false };
  }

  // Ensure space for the italic jump line at the end of the final line
  const lastIdx = rewrapped.length - 1;
  ctx.font = `italic 400 ${fontPx}px Georgia, "Times New Roman", serif`;
  const jumpW = ctx.measureText(` ${JUMP_LINE_TEXT}`).width;
  ctx.font = `400 ${fontPx}px Georgia, "Times New Roman", serif`;

  while (rewrapped[lastIdx] && ctx.measureText(rewrapped[lastIdx]).width + jumpW > maxWidth) {
    const lastWords = rewrapped[lastIdx].split(/\s+/).filter(Boolean);
    if (lastWords.length <= 2) break;
    lastWords.pop();
    const tail = lastWords[lastWords.length - 1].replace(/[,:;—–-]+$/, '');
    lastWords[lastWords.length - 1] = /[.!?…]["”’)]?$/.test(tail) ? tail : `${tail}…`;
    rewrapped[lastIdx] = lastWords.join(' ');
  }

  const fitsInline = ctx.measureText(rewrapped[lastIdx]).width + jumpW <= maxWidth;
  return { lines: rewrapped, jumpOnLastLine: fitsInline };
}

function drawJumpSuffix(
  ctx: CanvasRenderingContext2D,
  lineText: string,
  lineX: number,
  baselineY: number,
  fontPx: number
) {
  ctx.save();
  ctx.font = `400 ${fontPx}px Georgia, "Times New Roman", serif`;
  const textW = ctx.measureText(lineText).width;
  ctx.fillStyle = '#444444';
  ctx.font = `italic 400 ${fontPx}px Georgia, "Times New Roman", serif`;
  ctx.fillText(` ${JUMP_LINE_TEXT}`, lineX + textW, baselineY);
  ctx.restore();
}

/**
 * Fits a full headline into `maxLines` by stepping down font size if needed,
 * so headlines are never chopped off mid-sentence.
 */
function fitHeadline(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number,
  maxLines: number,
  startFontPx: number,
  minFontPx: number
): { fontPx: number; lines: string[] } {
  const text = formatBroadsheetHeadline(rawText);
  for (let px = startFontPx; px >= minFontPx; px -= 2) {
    ctx.font = `700 ${px}px Georgia, "Times New Roman", serif`;
    const lines = wrapAllLines(ctx, text, maxWidth);
    if (lines.length <= maxLines) {
      return { fontPx: px, lines };
    }
  }
  ctx.font = `700 ${minFontPx}px Georgia, "Times New Roman", serif`;
  const allLines = wrapAllLines(ctx, text, maxWidth);
  const lines = allLines.slice(0, maxLines);
  if (allLines.length > maxLines && lines.length > 0) {
    const lastIdx = lines.length - 1;
    const words = lines[lastIdx].split(/\s+/).filter(Boolean);
    while (words.length > 1 && ctx.measureText(`${words.join(' ')}…`).width > maxWidth) {
      words.pop();
    }
    lines[lastIdx] = `${words.join(' ').replace(/[,:;—–-]+$/, '')}…`;
  }
  return { fontPx: minFontPx, lines };
}

function wrapBodyLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): { lines: string[]; remainingWords: string[] } {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  let wordIndex = 0;

  for (; wordIndex < words.length; wordIndex++) {
    const word = words[wordIndex];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length >= maxLines) {
        current = '';
        break;
      }
      current = word;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
    wordIndex = words.length;
  }

  return { lines, remainingWords: words.slice(wordIndex) };
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, '#14415A');
    grad.addColorStop(1, '#0A44BD');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

function loadSingleImg(src?: string): Promise<HTMLImageElement | null> {
  if (!src || !src.trim()) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadArticleImage(article?: FrontPageArticle): Promise<HTMLImageElement | null> {
  if (!article) return null;
  if (article.photo_url) {
    const direct = await loadSingleImg(article.photo_url);
    if (direct) return direct;
  }
  const video = parseVideoEmbed(article.event_url || article.photo_url);
  if (video?.thumbnailUrl) {
    const maxRes = await loadSingleImg(video.thumbnailUrl);
    if (maxRes) return maxRes;
    const hq = await loadSingleImg(video.thumbnailUrl.replace('/maxresdefault.jpg', '/hqdefault.jpg'));
    if (hq) return hq;
  }
  return null;
}

/**
 * Draws a drop-cap paragraph and returns any remaining words so a second column
 * can continue seamlessly from the exact word where the first column ended.
 */
function drawDropCapParagraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  colW: number,
  fontPx: number,
  lineHeight: number,
  maxLines: number,
  singleColumnJump = false
): string[] {
  const clean = stripMarkdown(text);
  if (!clean) return [];
  const firstChar = clean[0].toUpperCase();
  const rest = clean.slice(1);

  ctx.save();
  ctx.fillStyle = '#111111';
  ctx.font = `700 ${Math.round(fontPx * 2.5)}px Georgia, "Times New Roman", serif`;
  ctx.fillText(firstChar, x, y + Math.round(fontPx * 2));
  const narrowGapChars = new Set(['A', 'L', 'T', 'V', 'W', 'Y']);
  const capPad = narrowGapChars.has(firstChar) ? 2 : 4;
  const capW = ctx.measureText(firstChar).width + capPad;

  ctx.font = `400 ${fontPx}px Georgia, "Times New Roman", serif`;
  const words = rest.split(/\s+/).filter(Boolean);
  let lineIdx = 0;
  let current = '';
  let wordIdx = 0;
  const fittedLines: string[] = [];

  const lineWidthAt = (idx: number) => (idx < 2 ? colW - capW : colW);
  const lineXAt = (idx: number) => (idx < 2 ? x + capW : x);

  for (; wordIdx < words.length; wordIdx++) {
    const word = words[wordIdx];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= lineWidthAt(lineIdx)) {
      current = candidate;
    } else {
      fittedLines.push(current);
      lineIdx++;
      if (lineIdx >= maxLines) {
        current = '';
        break;
      }
      current = word;
    }
  }
  if (current && lineIdx < maxLines) {
    fittedLines.push(current);
    wordIdx = words.length;
  }

  const remaining = words.slice(wordIdx);
  let renderLines = fittedLines;
  let jumpOnLastLine = false;

  if (singleColumnJump && remaining.length > 0) {
    if (fittedLines.length > 2) {
      // Keep lines 0..1 next to the drop cap fixed; cleanly sentence-trim lines 2+
      const bodyPrefix = fittedLines.slice(0, 2);
      const tailTrim = trimLinesToSentenceBoundary(
        ctx,
        fittedLines.slice(2),
        true,
        colW,
        fontPx,
        true
      );
      renderLines = [...bodyPrefix, ...tailTrim.lines];
      jumpOnLastLine = tailTrim.jumpOnLastLine;
    } else if (fittedLines.length > 0) {
      const lastIdx = fittedLines.length - 1;
      const tailTrim = trimLinesToSentenceBoundary(
        ctx,
        [fittedLines[lastIdx]],
        true,
        lineWidthAt(lastIdx),
        fontPx,
        true
      );
      renderLines = [...fittedLines.slice(0, lastIdx), ...tailTrim.lines];
      jumpOnLastLine = tailTrim.jumpOnLastLine;
    }
  }

  renderLines.forEach((line, idx) => {
    const bx = lineXAt(idx);
    const by = y + fontPx + idx * lineHeight;
    ctx.fillStyle = '#111111';
    ctx.font = `400 ${fontPx}px Georgia, "Times New Roman", serif`;
    ctx.fillText(line, bx, by);
    if (jumpOnLastLine && idx === renderLines.length - 1) {
      drawJumpSuffix(ctx, line, bx, by, fontPx);
    }
  });

  ctx.restore();
  return remaining;
}

export function FrontPageGeneratorModal({ lang, articles, onClose }: FrontPageGeneratorModalProps) {
  const isEn = lang === 'en';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const prioritized = useMemo(() => {
    const published = articles.filter((a) => a.status === 'published');
    const pool = published.length > 0 ? published : articles;
    return [...pool].sort((a, b) => {
      if ((b.is_featured ?? 0) !== (a.is_featured ?? 0)) {
        return (b.is_featured ?? 0) - (a.is_featured ?? 0);
      }
      return Date.parse(b.created_at) - Date.parse(a.created_at);
    });
  }, [articles]);

  const [leadSlug, setLeadSlug] = useState<string>(() => prioritized[0]?.slug ?? '');
  const [masthead, setMasthead] = useState('CIVICTECH JOURNAL');
  const [editionLine, setEditionLine] = useState(() => {
    const formatted = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
    return `Vol. 1 · No. 1 · ${formatted.toUpperCase()}`;
  });
  const [rendering, setRendering] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');

  const orderedStories = useMemo(() => {
    const lead = prioritized.find((a) => a.slug === leadSlug) ?? prioritized[0];
    if (!lead) return [];
    return [lead, ...prioritized.filter((a) => a.slug !== lead.slug)].slice(0, 7);
  }, [prioritized, leadSlug]);

  const catLabel = (slug: CategorySlug) =>
    CATEGORIES.find((c) => c.slug === slug)?.label.en.toUpperCase() ?? slug.toUpperCase();

  const renderCanvas = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || orderedStories.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setRendering(true);
    try {
      const lead = orderedStories[0];
      const second = orderedStories[1];
      const third = orderedStories[2];
      const side1 = orderedStories[3];
      const side2 = orderedStories[4];
      const bottom1 = orderedStories[5] ?? second ?? lead;
      const bottom2 = orderedStories[6] ?? third ?? lead;

      const [leadImg, secondImg, bottomImg1, bottomImg2] = await Promise.all([
        loadArticleImage(lead),
        loadArticleImage(second),
        loadArticleImage(bottom1),
        loadArticleImage(bottom2),
      ]);

      // Dark presentation backdrop
      ctx.fillStyle = '#1C2434';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Stacked newspaper pages on the right
      for (let i = 5; i >= 1; i--) {
        const offset = i * 9;
        ctx.fillStyle = i % 2 === 0 ? '#D4D6DC' : '#E6E7EC';
        ctx.fillRect(PAPER_X + offset, PAPER_Y + i * 3, PAPER_W, PAPER_H - i * 4);
      }

      // Main front page paper
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetX = 6;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = '#FCFBF8';
      ctx.fillRect(PAPER_X, PAPER_Y, PAPER_W, PAPER_H);
      ctx.restore();

      const pad = 34;
      const innerX = PAPER_X + pad;
      const innerW = PAPER_W - pad * 2;
      let cursorY = PAPER_Y + 26;

      // Top metadata strip
      ctx.fillStyle = '#222222';
      ctx.font = '700 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(editionLine, innerX, cursorY);
      const rightMeta = 'civictech.ph · By BetterGov.ph · FREE & OPEN';
      ctx.fillText(rightMeta, innerX + innerW - ctx.measureText(rightMeta).width, cursorY);

      cursorY += 10;
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(innerX, cursorY);
      ctx.lineTo(innerX + innerW, cursorY);
      ctx.stroke();

      // Masthead
      cursorY += 68;
      ctx.fillStyle = ACCENT;
      ctx.font = '900 76px Georgia, "Times New Roman", serif';
      const titleText = masthead.trim() || 'CIVICTECH JOURNAL';
      const titleW = ctx.measureText(titleText).width;
      const scaleX = titleW > innerW ? innerW / titleW : 1;
      ctx.save();
      ctx.translate(innerX + innerW / 2, cursorY);
      ctx.scale(scaleX, 1);
      ctx.textAlign = 'center';
      ctx.fillText(titleText, 0, 0);
      ctx.restore();

      cursorY += 20;
      ctx.fillStyle = '#444444';
      ctx.font = '700 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const tagline = 'PHILIPPINE CIVIC TECHNOLOGY · OPEN DATA · BUDGET TRANSPARENCY · DIGITAL GOVERNANCE';
      ctx.fillText(tagline, innerX + (innerW - ctx.measureText(tagline).width) / 2, cursorY);

      cursorY += 10;
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(innerX, cursorY);
      ctx.lineTo(innerX + innerW, cursorY);
      ctx.stroke();

      // Hero photo (only if the lead article has a real loaded image)
      if (leadImg) {
        cursorY += 12;
        const heroH = 290;
        drawCoverImage(ctx, leadImg, innerX, cursorY, innerW, heroH);

        // Lead kicker badge
        ctx.fillStyle = ACCENT;
        const leadKicker = (lead.kicker_en || catLabel(lead.category)).toUpperCase();
        ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const kW = ctx.measureText(leadKicker).width + 20;
        ctx.fillRect(innerX + 12, cursorY + heroH - 36, kW, 24);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(leadKicker, innerX + 22, cursorY + heroH - 20);

        cursorY += heroH + 44;
      } else {
        cursorY += 28;
        ctx.fillStyle = ACCENT;
        ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText((lead.kicker_en || catLabel(lead.category)).toUpperCase(), innerX, cursorY);
        cursorY += 38;
      }

      // Auto-fitted Lead Headline (allow up to 3 lines if needed so full title never truncates)
      const fittedLead = fitHeadline(ctx, lead.title_en, innerW, 3, 44, 28);
      ctx.fillStyle = '#111111';
      ctx.font = `700 ${fittedLead.fontPx}px Georgia, "Times New Roman", serif`;
      const leadLineH = Math.round(fittedLead.fontPx * 1.12);
      for (const line of fittedLead.lines) {
        ctx.fillText(line, innerX, cursorY);
        cursorY += leadLineH;
      }

      // Lead byline
      cursorY -= 8;
      ctx.fillStyle = '#444444';
      ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(`BY ${(lead.author_name || 'CIVICTECH NEWSROOM').toUpperCase()}`, innerX, cursorY);
      cursorY += 12;

      // Combine deck + body so 2nd column flows cleanly without mid-word slicing
      const leadCopy = [lead.deck_en, lead.body_en].map((s) => stripMarkdown(s || '')).filter(Boolean).join(' ');
      const colGap = 24;
      const twoColW = (innerW - colGap) / 2;
      const remainingLeadWords = drawDropCapParagraph(ctx, leadCopy, innerX, cursorY, twoColW, 15.5, 20, 4);

      if (remainingLeadWords.length > 0) {
        ctx.fillStyle = '#222222';
        ctx.font = '400 15.5px Georgia, "Times New Roman", serif';
        const { lines: rawRightLines, remainingWords: leadOverflow } = wrapBodyLines(
          ctx,
          remainingLeadWords.join(' '),
          twoColW,
          4
        );
        const trimmedLead = trimLinesToSentenceBoundary(
          ctx,
          rawRightLines,
          leadOverflow.length > 0,
          twoColW,
          15.5,
          true
        );
        trimmedLead.lines.forEach((l, idx) => {
          const lx = innerX + twoColW + colGap;
          const ly = cursorY + 15.5 + idx * 20;
          ctx.fillStyle = '#222222';
          ctx.font = '400 15.5px Georgia, "Times New Roman", serif';
          ctx.fillText(l, lx, ly);
          if (trimmedLead.jumpOnLastLine && idx === trimmedLead.lines.length - 1) {
            drawJumpSuffix(ctx, l, lx, ly, 15.5);
          }
        });
      }

      cursorY += 94;
      ctx.strokeStyle = '#CFCFCF';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX, cursorY);
      ctx.lineTo(innerX + innerW, cursorY);
      ctx.stroke();
      cursorY += 16;

      // Middle 2-column broadsheet section
      const leftW = Math.round(innerW * 0.54);
      const rightX = innerX + leftW + 24;
      const rightW = innerW - leftW - 24;
      const bottomY = PAPER_Y + PAPER_H - 154;

      // Vertical divider
      ctx.strokeStyle = '#D4D4D4';
      ctx.beginPath();
      ctx.moveTo(innerX + leftW + 12, cursorY);
      ctx.lineTo(innerX + leftW + 12, bottomY - 14);
      ctx.stroke();

      let leftY = cursorY;
      if (second) {
        if (secondImg) {
          const secImgH = 185;
          drawCoverImage(ctx, secondImg, innerX, leftY, leftW, secImgH);
          leftY += secImgH + 24;
        } else {
          leftY += 12;
        }

        ctx.fillStyle = ACCENT;
        ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(catLabel(second.category), innerX, leftY);
        leftY += 26;

        const fittedSec = fitHeadline(ctx, second.title_en, leftW, 3, 27, 21);
        ctx.fillStyle = '#111111';
        ctx.font = `700 ${fittedSec.fontPx}px Georgia, "Times New Roman", serif`;
        const secLineH = Math.round(fittedSec.fontPx * 1.15);
        for (const l of fittedSec.lines) {
          ctx.fillText(l, innerX, leftY);
          leftY += secLineH;
        }
        ctx.fillStyle = '#444444';
        ctx.font = '700 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(`BY ${(second.author_name || 'CIVICTECH NEWSROOM').toUpperCase()}`, innerX, leftY - 2);
        leftY += 10;
        drawDropCapParagraph(
          ctx,
          [second.deck_en, second.body_en].filter(Boolean).join(' '),
          innerX,
          leftY,
          leftW,
          15,
          19,
          3,
          true
        );
        leftY += 68;
      }

      if (third && leftY < bottomY - 75) {
        ctx.strokeStyle = '#D4D4D4';
        ctx.beginPath();
        ctx.moveTo(innerX, leftY);
        ctx.lineTo(innerX + leftW, leftY);
        ctx.stroke();
        leftY += 20;
        ctx.fillStyle = ACCENT;
        ctx.font = '700 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(catLabel(third.category), innerX, leftY);
        leftY += 24;
        const fittedThird = fitHeadline(ctx, third.title_en, leftW, 3, 23, 18);
        ctx.fillStyle = '#111111';
        ctx.font = `700 ${fittedThird.fontPx}px Georgia, "Times New Roman", serif`;
        const thirdLineH = Math.round(fittedThird.fontPx * 1.15);
        for (const l of fittedThird.lines) {
          ctx.fillText(l, innerX, leftY);
          leftY += thirdLineH;
        }
        const availLeftLines = Math.floor((bottomY - 16 - leftY) / 19);
        if (availLeftLines >= 2) {
          ctx.fillStyle = '#444444';
          ctx.font = '700 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          ctx.fillText(`BY ${(third.author_name || 'CIVICTECH NEWSROOM').toUpperCase()}`, innerX, leftY - 2);
          leftY += 10;
          const bodyLines = Math.min(5, Math.floor((bottomY - 16 - leftY) / 19));
          if (bodyLines >= 2) {
            drawDropCapParagraph(
              ctx,
              [third.deck_en, third.body_en].filter(Boolean).join(' '),
              innerX,
              leftY,
              leftW,
              15,
              19,
              bodyLines,
              true
            );
          }
        }
      }

      // Right column stacked stories — dynamically allocate excerpt lines to fill column cleanly
      let rightY = cursorY + 12;
      const rightItems = [side1, side2].filter(Boolean);
      rightItems.forEach((item, idx) => {
        if (rightY > bottomY - 90) return;
        ctx.fillStyle = ACCENT;
        ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(catLabel(item.category), rightX, rightY);
        rightY += 24;

        const fittedSide = fitHeadline(ctx, item.title_en, rightW, 3, 25, 19);
        ctx.fillStyle = '#111111';
        ctx.font = `700 ${fittedSide.fontPx}px Georgia, "Times New Roman", serif`;
        const sideLineH = Math.round(fittedSide.fontPx * 1.15);
        for (const l of fittedSide.lines) {
          ctx.fillText(l, rightX, rightY);
          rightY += sideLineH;
        }

        ctx.fillStyle = '#444444';
        ctx.font = '700 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(`BY ${(item.author_name || 'CIVICTECH NEWSROOM').toUpperCase()}`, rightX, rightY - 2);
        rightY += 10;

        const isLast = idx === rightItems.length - 1;
        const maxLinesHere = isLast
          ? Math.max(3, Math.min(7, Math.floor((bottomY - 16 - rightY) / 19)))
          : 5;

        drawDropCapParagraph(
          ctx,
          [item.deck_en, item.body_en].filter(Boolean).join(' '),
          rightX,
          rightY,
          rightW,
          15,
          19,
          maxLinesHere,
          true
        );
        rightY += maxLinesHere * 19 + 16;

        if (!isLast && rightY < bottomY - 90) {
          ctx.strokeStyle = '#D4D4D4';
          ctx.beginPath();
          ctx.moveTo(rightX, rightY);
          ctx.lineTo(rightX + rightW, rightY);
          ctx.stroke();
          rightY += 20;
        }
      });

      // Bottom broadsheet category strips
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(innerX, bottomY);
      ctx.lineTo(innerX + innerW, bottomY);
      ctx.stroke();

      const stripW = (innerW - 20) / 2;
      const drawBottomBox = (
        item: FrontPageArticle | undefined,
        img: HTMLImageElement | null,
        bx: number
      ) => {
        if (!item) return;
        const by = bottomY + 12;
        ctx.strokeStyle = '#D4D4D4';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, stripW, 114);

        const thumbW = img ? 148 : 0;
        if (img) {
          drawCoverImage(ctx, img, bx + stripW - thumbW - 8, by + 8, thumbW, 98);
        }

        const textW = img ? stripW - thumbW - 26 : stripW - 24;
        ctx.fillStyle = ACCENT;
        ctx.font = '700 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(catLabel(item.category), bx + 12, by + 24);

        const fittedBot = fitHeadline(ctx, item.title_en, textW, 2, 18, 12.5);
        ctx.fillStyle = '#111111';
        ctx.font = `700 ${fittedBot.fontPx}px Georgia, "Times New Roman", serif`;
        let ty = by + 44;
        const botLineH = Math.round(fittedBot.fontPx * 1.18);
        for (const l of fittedBot.lines) {
          ctx.fillText(l, bx + 12, ty);
          ty += botLineH;
        }
        ty += 4;
        const deckText = stripMarkdown(item.deck_en || item.body_en || '');
        if (deckText && ty < by + 98) {
          ctx.fillStyle = '#444444';
          ctx.font = '400 12.5px Georgia, "Times New Roman", serif';
          const availDeckLines = Math.min(2, Math.floor((by + 108 - ty) / 16));
          if (availDeckLines > 0) {
            const { lines: rawDeckLines, remainingWords: deckOverflow } = wrapBodyLines(
              ctx,
              deckText,
              textW,
              availDeckLines
            );
            const trimmedDeck = trimLinesToSentenceBoundary(
              ctx,
              rawDeckLines,
              deckOverflow.length > 0,
              textW,
              12.5,
              false
            );
            for (const dl of trimmedDeck.lines) {
              ctx.fillText(dl, bx + 12, ty);
              ty += 16;
            }
          }
        }
      };

      drawBottomBox(bottom1, bottomImg1, innerX);
      drawBottomBox(bottom2, bottomImg2, innerX + stripW + 20);
    } finally {
      setRendering(false);
    }
  }, [orderedStories, masthead, editionLine]);

  useEffect(() => {
    void renderCanvas();
  }, [renderCanvas]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `civictech-front-page-${new Date().toISOString().slice(0, 10)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleCopyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setCopyStatus('');
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob || typeof ClipboardItem === 'undefined') {
        throw new Error('Clipboard image copy is not supported in this browser.');
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopyStatus(isEn ? 'Copied PNG to clipboard!' : 'Nakopya ang larawan!');
    } catch {
      setCopyStatus(isEn ? 'Use Download PNG to save and share.' : 'Gamitin ang Download PNG.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Front Page Generator"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(15, 20, 30, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        style={{
          background: '#fff',
          width: '100%',
          maxWidth: 1060,
          maxHeight: '92vh',
          overflowY: 'auto',
          border: '2px solid #111',
          padding: 22,
          display: 'grid',
          gridTemplateColumns: 'minmax(260px, 320px) 1fr',
          gap: 24,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              {isEn ? 'Social Front Page Generator' : 'Front Page Generator'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              style={{ border: '1px solid #CCC', background: '#fff', padding: '4px 10px', cursor: 'pointer', fontSize: 12 }}
            >
              {isEn ? 'Close' : 'Isara'}
            </button>
          </div>

          <p style={{ margin: 0, fontSize: 12, color: '#555', lineHeight: 1.5 }}>
            {isEn
              ? 'Generates a 1200×1500 broadsheet-style PNG from your Archive articles, ready to share on Facebook, X, or Instagram.'
              : 'Gumagawa ng 1200×1500 broadsheet PNG mula sa mga artikulo sa Arkibo.'}
          </p>

          <label style={{ fontSize: 12, fontWeight: 600 }}>
            {isEn ? 'Masthead Title' : 'Pamagat ng Masthead'}
            <input
              value={masthead}
              onChange={(e) => setMasthead(e.target.value)}
              maxLength={32}
              style={{ display: 'block', width: '100%', minHeight: 36, marginTop: 4, padding: '0 10px', boxSizing: 'border-box' }}
            />
          </label>

          <label style={{ fontSize: 12, fontWeight: 600 }}>
            {isEn ? 'Edition & Date Line' : 'Linya ng Edisyon at Petsa'}
            <input
              value={editionLine}
              onChange={(e) => setEditionLine(e.target.value)}
              maxLength={64}
              style={{ display: 'block', width: '100%', minHeight: 36, marginTop: 4, padding: '0 10px', boxSizing: 'border-box' }}
            />
          </label>

          <label style={{ fontSize: 12, fontWeight: 600 }}>
            {isEn ? 'Lead Story' : 'Pangunahing Balita'}
            <select
              value={leadSlug}
              onChange={(e) => setLeadSlug(e.target.value)}
              style={{ display: 'block', width: '100%', minHeight: 36, marginTop: 4, padding: '0 8px' }}
            >
              {prioritized.map((a) => (
                <option key={a.slug} value={a.slug}>
                  {a.title_en}
                </option>
              ))}
            </select>
          </label>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
            <button
              type="button"
              onClick={handleDownload}
              disabled={rendering || orderedStories.length === 0}
              style={{
                minHeight: 42,
                border: 0,
                background: ACCENT,
                color: '#fff',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              {isEn ? 'Download Front Page PNG' : 'I-download ang Front Page PNG'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyImage()}
              disabled={rendering || orderedStories.length === 0}
              style={{
                minHeight: 40,
                border: '1px solid #111',
                background: '#fff',
                color: '#111',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              {isEn ? 'Copy Image to Clipboard' : 'Kopyahin ang Larawan'}
            </button>
            {copyStatus && (
              <span style={{ fontSize: 12, color: ACCENT, fontWeight: 600 }}>{copyStatus}</span>
            )}
          </div>
        </div>

        <div
          style={{
            background: '#1C2434',
            padding: 12,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            style={{
              width: '100%',
              maxWidth: 540,
              height: 'auto',
              display: 'block',
            }}
          />
        </div>
      </div>
    </div>
  );
}
