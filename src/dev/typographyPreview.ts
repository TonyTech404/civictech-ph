// Loaded only by Vite development mode; production keeps the published typography.
const options = [
  { id: 'original', label: 'Original · Inter', family: '', query: '', fallback: 'sans-serif', note: 'Current site typography. Use this as the baseline.' },
  { id: 'figtree', label: 'Figtree · Humanist', family: 'Figtree', query: 'Figtree:ital,wght@0,400..700;1,400..700', fallback: 'sans-serif', note: 'Open, rounded shapes with a friendly editorial feel.' },
  { id: 'manrope', label: 'Manrope · Geometric', family: 'Manrope', query: 'Manrope:wght@400..700', fallback: 'sans-serif', note: 'Geometric forms and a strong, compact headline rhythm.' },
  { id: 'public-sans', label: 'Public Sans · Civic', family: 'Public Sans', query: 'Public+Sans:ital,wght@0,400..700;1,400..700', fallback: 'sans-serif', note: 'Straightforward forms and a restrained civic publication feel.' },
  { id: 'ibm-plex', label: 'IBM Plex Sans · Technical', family: 'IBM Plex Sans', query: 'IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700', fallback: 'sans-serif', note: 'Distinctive details with an industrial, technology-oriented voice.' },
  { id: 'barlow', label: 'Barlow · Newsroom', family: 'Barlow', query: 'Barlow:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700', fallback: 'sans-serif', note: 'Narrower proportions for denser headlines and a brisk reading rhythm.' },
  { id: 'dm-sans', label: 'DM Sans · Contemporary', family: 'DM Sans', query: 'DM+Sans:ital,wght@0,400..700;1,400..700', fallback: 'sans-serif', note: 'Rounded geometry with a clean, contemporary magazine feel.' },
  { id: 'lora', label: 'Lora · Serif contrast', family: 'Lora', query: 'Lora:ital,wght@0,400..700;1,400..700', fallback: 'serif', note: 'A more calligraphic serif alternative with pronounced curves.' },
];

export function mountTypographyPreview() {
  const root = document.documentElement;
  const storageKey = 'civictech-typography-preview';
  const style = document.createElement('style');
  style.textContent = `
    html[data-editorial-preview] :is(.hero-title, .feature-title, .story-title,
      .category-story-title, .author-story-title, .article-title,
      .article-main .rich-h2, .article-main .rich-h3) {
      font-family: var(--preview-editorial-font) !important;
      font-optical-sizing: auto;
      font-weight: 600 !important;
      letter-spacing: -0.015em !important;
    }
    html[data-editorial-preview] :is(.article-main, .article-deck,
      .home-lead-deck, .home-longread-deck, .category-story-deck, .author-story-deck) {
      font-family: var(--preview-editorial-font) !important;
      font-optical-sizing: auto;
    }
  `;
  document.head.append(style);

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;bottom:16px;left:16px;z-index:10000;max-width:calc(100vw - 32px);';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host { color:#111; font:13px/1.5 system-ui,sans-serif; }
      details { width:280px; max-width:calc(100vw - 32px); background:#fff;
        border:1px solid #bbb; box-shadow:0 4px 24px #0002; }
      summary { padding:10px 14px; cursor:pointer; font-weight:600; }
      .controls { padding:0 14px 14px; }
      label { display:block; margin-bottom:6px; }
      select { box-sizing:border-box; width:100%; min-height:40px; padding:6px;
        font:inherit; color:inherit; background:#fff; border:1px solid #777; }
      select:focus-visible, summary:focus-visible { outline:2px solid #0A44BD; outline-offset:3px; }
      p { margin:10px 0 0; color:#444; }
      small { display:block; margin-top:10px; color:#555; }
    </style>
    <details open>
      <summary>Editorial typography · Local preview</summary>
      <div class="controls">
        <label for="typeface">Compare typefaces</label>
        <select id="typeface"></select>
        <p aria-live="polite"></p>
        <small>Headlines and reading text. Navigation stays in Inter.</small>
      </div>
    </details>
  `;
  const select = shadow.querySelector('select')!;
  const note = shadow.querySelector('p')!;
  for (const option of options) select.add(new Option(option.label, option.id));

  const fontLinks: HTMLLinkElement[] = [];
  const apply = () => {
    const option = options.find(item => item.id === select.value) ?? options[0];
    if (option.family) {
      root.dataset.editorialPreview = option.id;
      root.style.setProperty('--preview-editorial-font', `'${option.family}', ${option.fallback === 'serif' ? 'Georgia, serif' : 'var(--font-sans)'}`);
      if (!fontLinks.some(link => link.dataset.family === option.id)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = `https://fonts.googleapis.com/css2?family=${option.query}&display=swap`;
        link.dataset.family = option.id;
        document.head.append(link);
        fontLinks.push(link);
      }
    } else {
      delete root.dataset.editorialPreview;
      root.style.removeProperty('--preview-editorial-font');
    }
    note.textContent = option.note;
    try { sessionStorage.setItem(storageKey, option.id); } catch { /* Optional preference. */ }
  };
  let saved: string | null = null;
  try { saved = sessionStorage.getItem(storageKey); } catch { /* Use the baseline. */ }
  select.value = options.some(option => option.id === saved) ? saved! : 'original';
  select.addEventListener('change', apply);
  apply();
  document.body.append(host);

  import.meta.hot?.dispose(() => {
    host.remove();
    style.remove();
    fontLinks.forEach(link => link.remove());
    delete root.dataset.editorialPreview;
    root.style.removeProperty('--preview-editorial-font');
  });
}
