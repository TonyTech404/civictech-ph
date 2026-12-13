import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, type CategorySlug } from '../data/articles';
import type { Lang } from '../data/i18n';

export interface FrontPageArticle {
  slug: string;
  category: CategorySlug;
  kicker_en: string;
  title_en: string;
  deck_en: string;
  body_en?: string;
  author_name: string;
  photo_url?: string;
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
const PAPER_Y = 48;
const PAPER_W = 1016;
const PAPER_H = 1404;

function stripMarkdown(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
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
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth - 14) {
      lines[maxLines - 1] = `${last.slice(0, Math.max(0, last.length - 3))}...`;
    }
  }
  return lines;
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

function loadImg(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawDropCapParagraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  colW: number,
  lineHeight: number,
  maxLines: number
) {
  const clean = stripMarkdown(text);
  if (!clean) return;
  const firstChar = clean[0].toUpperCase();
  const rest = clean.slice(1);

  ctx.save();
  ctx.fillStyle = '#111111';
  ctx.font = '700 36px Georgia, "Times New Roman", serif';
  ctx.fillText(firstChar, x, y + 28);
  const capW = ctx.measureText(firstChar).width + 6;

  ctx.font = '400 13.5px Georgia, "Times New Roman", serif';
  const words = rest.split(/\s+/).filter(Boolean);
  let lineIdx = 0;
  let current = '';

  const lineWidthAt = (idx: number) => (idx < 2 ? colW - capW : colW);
  const lineXAt = (idx: number) => (idx < 2 ? x + capW : x);

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= lineWidthAt(lineIdx)) {
      current = candidate;
    } else {
      ctx.fillText(current, lineXAt(lineIdx), y + 12 + lineIdx * lineHeight);
      lineIdx++;
      if (lineIdx >= maxLines) {
        current = '';
        break;
      }
      current = word;
    }
  }
  if (current && lineIdx < maxLines) {
    ctx.fillText(current, lineXAt(lineIdx), y + 12 + lineIdx * lineHeight);
  }
  ctx.restore();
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
        loadImg(lead?.photo_url || '/images/congress-session.jpg'),
        loadImg(second?.photo_url || '/images/digital-services.jpg'),
        loadImg(bottom1?.photo_url || '/images/election-observers.jpg'),
        loadImg(bottom2?.photo_url || '/images/manila-city-hall.jpg'),
      ]);

      // Dark presentation backdrop
      ctx.fillStyle = '#1C2434';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Stacked newspaper pages on the right for broadsheet depth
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
      ctx.fillStyle = '#333333';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(editionLine, innerX, cursorY);
      const rightMeta = 'civictech.ph · By BetterGov.ph · FREE & OPEN';
      const rightMetaW = ctx.measureText(rightMeta).width;
      ctx.fillText(rightMeta, innerX + innerW - rightMetaW, cursorY);

      cursorY += 10;
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(innerX, cursorY);
      ctx.lineTo(innerX + innerW, cursorY);
      ctx.stroke();

      // Masthead
      cursorY += 64;
      ctx.fillStyle = ACCENT;
      ctx.font = '900 70px Georgia, "Times New Roman", serif';
      const titleText = masthead.trim() || 'CIVICTECH JOURNAL';
      const titleW = ctx.measureText(titleText).width;
      const scaleX = titleW > innerW ? innerW / titleW : 1;
      ctx.save();
      ctx.translate(innerX + innerW / 2, cursorY);
      ctx.scale(scaleX, 1);
      ctx.textAlign = 'center';
      ctx.fillText(titleText, 0, 0);
      ctx.restore();

      cursorY += 18;
      ctx.fillStyle = '#444444';
      ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const tagline = 'PHILIPPINE CIVIC TECHNOLOGY · OPEN DATA · BUDGET TRANSPARENCY · DIGITAL GOVERNANCE';
      const tagW = ctx.measureText(tagline).width;
      ctx.fillText(tagline, innerX + (innerW - tagW) / 2, cursorY);

      cursorY += 10;
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(innerX, cursorY);
      ctx.lineTo(innerX + innerW, cursorY);
      ctx.stroke();

      // Hero photo
      cursorY += 12;
      const heroH = 310;
      drawCoverImage(ctx, leadImg, innerX, cursorY, innerW, heroH);

      // Lead kicker badge over bottom-left of hero photo
      ctx.fillStyle = ACCENT;
      const leadKicker = (lead.kicker_en || catLabel(lead.category)).toUpperCase();
      ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const kW = ctx.measureText(leadKicker).width + 18;
      ctx.fillRect(innerX + 12, cursorY + heroH - 34, kW, 22);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(leadKicker, innerX + 21, cursorY + heroH - 19);

      cursorY += heroH + 46;

      // Lead headline
      ctx.fillStyle = '#111111';
      ctx.font = '700 44px Georgia, "Times New Roman", serif';
      const leadLines = wrapLines(ctx, lead.title_en, innerW, 2);
      for (const line of leadLines) {
        ctx.fillText(line, innerX, cursorY);
        cursorY += 48;
      }

      // Lead byline + 2-column deck/excerpt
      cursorY -= 12;
      ctx.fillStyle = '#555555';
      ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(`BY ${(lead.author_name || 'CIVICTECH NEWSROOM').toUpperCase()}`, innerX, cursorY);
      cursorY += 12;

      const leadText = stripMarkdown(lead.deck_en || lead.body_en || '');
      const colGap = 24;
      const twoColW = (innerW - colGap) / 2;
      drawDropCapParagraph(ctx, leadText, innerX, cursorY, twoColW, 18, 4);
      ctx.fillStyle = '#222222';
      ctx.font = '400 13.5px Georgia, "Times New Roman", serif';
      const rightColLines = wrapLines(ctx, leadText.slice(120) || leadText, twoColW, 4);
      rightColLines.forEach((l, idx) => {
        ctx.fillText(l, innerX + twoColW + colGap, cursorY + 12 + idx * 18);
      });

      cursorY += 86;
      ctx.strokeStyle = '#CFCFCF';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX, cursorY);
      ctx.lineTo(innerX + innerW, cursorY);
      ctx.stroke();
      cursorY += 18;

      // Middle 2-column broadsheet section (Left 58% photo story + 3rd story, Right 40% briefs)
      const leftW = Math.round(innerW * 0.56);
      const rightX = innerX + leftW + 24;
      const rightW = innerW - leftW - 24;

      // Vertical divider
      ctx.strokeStyle = '#D4D4D4';
      ctx.beginPath();
      ctx.moveTo(innerX + leftW + 12, cursorY);
      ctx.lineTo(innerX + leftW + 12, cursorY + 465);
      ctx.stroke();

      let leftY = cursorY;
      if (second) {
        const secImgH = 195;
        drawCoverImage(ctx, secondImg, innerX, leftY, leftW, secImgH);
        leftY += secImgH + 26;

        ctx.fillStyle = ACCENT;
        ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(catLabel(second.category), innerX, leftY);
        leftY += 24;

        ctx.fillStyle = '#111111';
        ctx.font = '700 25px Georgia, "Times New Roman", serif';
        for (const l of wrapLines(ctx, second.title_en, leftW, 2)) {
          ctx.fillText(l, innerX, leftY);
          leftY += 28;
        }
        ctx.fillStyle = '#555555';
        ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(`BY ${(second.author_name || 'CIVICTECH NEWSROOM').toUpperCase()}`, innerX, leftY - 2);
        leftY += 10;
        drawDropCapParagraph(ctx, second.deck_en || second.body_en || '', innerX, leftY, leftW, 17, 3);
        leftY += 66;
      }

      if (third) {
        ctx.strokeStyle = '#D4D4D4';
        ctx.beginPath();
        ctx.moveTo(innerX, leftY);
        ctx.lineTo(innerX + leftW, leftY);
        ctx.stroke();
        leftY += 22;
        ctx.fillStyle = ACCENT;
        ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(catLabel(third.category), innerX, leftY);
        leftY += 22;
        ctx.fillStyle = '#111111';
        ctx.font = '700 22px Georgia, "Times New Roman", serif';
        for (const l of wrapLines(ctx, third.title_en, leftW, 2)) {
          ctx.fillText(l, innerX, leftY);
          leftY += 25;
        }
      }

      // Right column stacked stories
      let rightY = cursorY + 14;
      for (const item of [side1, side2].filter(Boolean)) {
        ctx.fillStyle = ACCENT;
        ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(catLabel(item.category), rightX, rightY);
        rightY += 24;

        ctx.fillStyle = '#111111';
        ctx.font = '700 24px Georgia, "Times New Roman", serif';
        for (const l of wrapLines(ctx, item.title_en, rightW, 3)) {
          ctx.fillText(l, rightX, rightY);
          rightY += 27;
        }

        ctx.fillStyle = '#555555';
        ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(`BY ${(item.author_name || 'CIVICTECH NEWSROOM').toUpperCase()}`, rightX, rightY);
        rightY += 12;

        drawDropCapParagraph(ctx, item.deck_en || item.body_en || '', rightX, rightY, rightW, 17, 4);
        rightY += 86;

        ctx.strokeStyle = '#D4D4D4';
        ctx.beginPath();
        ctx.moveTo(rightX, rightY);
        ctx.lineTo(rightX + rightW, rightY);
        ctx.stroke();
        rightY += 22;
      }

      // Bottom broadsheet category strips
      const bottomY = PAPER_Y + PAPER_H - 165;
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
        const by = bottomY + 14;
        ctx.strokeStyle = '#D4D4D4';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, stripW, 120);

        const thumbW = 148;
        drawCoverImage(ctx, img, bx + stripW - thumbW - 8, by + 8, thumbW, 104);

        const textW = stripW - thumbW - 26;
        ctx.fillStyle = ACCENT;
        ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(catLabel(item.category), bx + 12, by + 24);

        ctx.fillStyle = '#111111';
        ctx.font = '700 17px Georgia, "Times New Roman", serif';
        let ty = by + 48;
        for (const l of wrapLines(ctx, item.title_en, textW, 3)) {
          ctx.fillText(l, bx + 12, ty);
          ty += 21;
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
      aria-label={isEn ? 'Front Page Generator' : 'Front Page Generator'}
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
