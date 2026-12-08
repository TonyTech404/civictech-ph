// Loaded only by Vite development mode; production keeps the published typography.
const options = [
  { id: 'original', label: 'Original · Inter', family: '', query: '', note: 'Current site typography. Use this as the baseline.' },
  { id: 'newsreader', label: 'Newsreader · Editorial', family: 'Newsreader', query: 'Newsreader:ital,opsz,wght@0,6..72,400..700;1,6..72,400..700', note: 'Expressive headlines and a lighter, flowing reading texture.' },
  { id: 'source-serif', label: 'Source Serif 4 · Newspaper', family: 'Source Serif 4', query: 'Source+Serif+4:ital,opsz,wght@0,8..60,400..700;1,8..60,400..700', note: 'Sturdy headlines and an even, familiar newspaper text.' },
  { id: 'literata', label: 'Literata · Literary', family: 'Literata', query: 'Literata:ital,opsz,wght@0,7..72,400..700;1,7..72,400..700', note: 'Bookish detail and a broad, generous reading texture.' },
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
      root.style.setProperty('--preview-editorial-font', `'${option.family}', Georgia, serif`);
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
