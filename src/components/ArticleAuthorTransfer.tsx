import { useEffect, useState } from 'react';
import type { Lang } from '../data/i18n';

interface Author { id: string; name: string; email: string; role: string }
interface Props {
  slug: string;
  title: string;
  currentAuthor: string;
  lang: Lang;
  disabled: boolean;
  getToken: () => Promise<string | null>;
  onBusy: (busy: boolean) => void;
  onTransferred: (slug: string, authorName: string) => void;
}

export function ArticleAuthorTransfer({ slug, title, currentAuthor, lang, disabled, getToken, onBusy, onTransferred }: Props) {
  const isEn = lang === 'en';
  const [query, setQuery] = useState('');
  const [authors, setAuthors] = useState<Author[]>([]);
  const [selected, setSelected] = useState<Author | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setAuthors([]);
    setNotice(null);
    const timer = setTimeout(async () => {
      try {
        const token = await getToken();
        if (controller.signal.aborted) return;
        const response = await fetch(`/api/users?authors=1&query=${encodeURIComponent(query.trim())}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: controller.signal,
        });
        const data = await response.json() as { ok?: boolean; users?: Author[]; error?: string };
        if (!response.ok || !data.ok) throw new Error(data.error || (isEn ? 'Could not load authors.' : 'Hindi ma-load ang mga may-akda.'));
        if (!controller.signal.aborted) setAuthors(data.users || []);
      } catch (error) {
        if (!controller.signal.aborted) setNotice({ text: error instanceof Error ? error.message : (isEn ? 'Could not load authors.' : 'Hindi ma-load ang mga may-akda.'), error: true });
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [getToken, isEn, query, retry]);

  const transfer = async () => {
    if (!selected || busy || disabled) return;
    setBusy(true);
    onBusy(true);
    setNotice(null);
    try {
      const token = await getToken();
      const response = await fetch('/api/articles', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ slug, transferToUserId: selected.id }),
      });
      const data = await response.json() as { ok?: boolean; authorName?: string; error?: string };
      if (!response.ok || !data.ok || !data.authorName) throw new Error(data.error || (isEn ? 'Could not transfer article.' : 'Hindi mailipat ang artikulo.'));
      onTransferred(slug, data.authorName);
      setNotice({ text: isEn ? `Article transferred to ${data.authorName}.` : `Nailipat ang artikulo kay ${data.authorName}.`, error: false });
      setSelected(null);
      setConfirming(false);
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : (isEn ? 'Could not transfer article.' : 'Hindi mailipat ang artikulo.'), error: true });
    } finally { setBusy(false); onBusy(false); }
  };

  const blocked = disabled || busy;
  const control = { width: '100%', boxSizing: 'border-box' as const, minHeight: 44, padding: '10px 12px', border: '1px solid #ccc', font: 'inherit', fontSize: 14, background: '#fff', color: '#111' };
  const button = { minHeight: 42, padding: '8px 16px', border: '1px solid #0A44BD', font: 'inherit', fontSize: 13, fontWeight: 600, cursor: blocked ? 'wait' : 'pointer' };
  return (
    <fieldset disabled={blocked} style={{ margin: '0 0 24px', padding: 20, border: '1px solid #ddd', minWidth: 0 }}>
      <legend style={{ padding: '0 8px', fontSize: 14, fontWeight: 700 }}>{isEn ? 'Transfer author' : 'Ilipat sa ibang may-akda'}</legend>
      <p style={{ margin: '0 0 12px', fontSize: 13, lineHeight: 1.6 }}>
        {isEn ? 'Current author:' : 'Kasalukuyang may-akda:'} <strong>{currentAuthor || 'CivicTech Journal Newsroom'}</strong><br />
        {isEn ? 'Choose a team member to change the byline and article ownership. The new author will be able to edit this article.' : 'Pumili ng miyembro ng team upang palitan ang may-akda at pagmamay-ari. Mae-edit ng bagong may-akda ang artikulong ito.'}
      </p>
      <label htmlFor="article-author-search" style={{ display: 'block', fontSize: 13, marginBottom: 6 }}>{isEn ? 'Search authors by name or email' : 'Hanapin ang may-akda gamit ang pangalan o email'}</label>
      <input id="article-author-search" type="search" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} style={{ ...control, marginBottom: 12 }} />
      <label htmlFor="article-author-target" style={{ display: 'block', fontSize: 13, marginBottom: 6 }}>{isEn ? 'New author' : 'Bagong may-akda'}</label>
      <select id="article-author-target" value={selected?.id || ''} disabled={blocked || loading} onChange={e => { setSelected(authors.find(author => author.id === e.target.value) || null); setConfirming(false); setNotice(null); }} style={{ ...control, marginBottom: 12 }}>
        <option value="">{loading ? (isEn ? 'Loading authors…' : 'Nilo-load ang mga may-akda…') : (isEn ? 'Select an author' : 'Pumili ng may-akda')}</option>
        {selected && !authors.some(author => author.id === selected.id) && <option value={selected.id}>{selected.name} ({selected.email})</option>}
        {authors.map(author => <option key={author.id} value={author.id}>{author.name} ({author.email}) · {author.role}</option>)}
      </select>
      {!loading && !authors.length && !notice?.error && <p style={{ fontSize: 13 }}>{isEn ? 'No eligible authors found. Search for another team member; they need a staff role and a verified primary email.' : 'Walang nahanap na may-akda. Maghanap ng ibang miyembro na may staff role at beripikadong pangunahing email.'}</p>}
      {confirming && selected ? (
        <div role="group" aria-label={isEn ? 'Confirm author transfer' : 'Kumpirmahin ang paglipat'}>
          <p style={{ fontSize: 14, lineHeight: 1.6, overflowWrap: 'anywhere' }}>
            {isEn ? `Transfer “${title}” from ${currentAuthor || 'CivicTech Journal Newsroom'} to ${selected.name}?` : `Ilipat ang “${title}” mula kay ${currentAuthor || 'CivicTech Journal Newsroom'} kay ${selected.name}?`}<br />
            {isEn ? 'This changes the author name, biography and editing ownership immediately. Other unsaved edits stay in this form.' : 'Agad na mapapalitan ang pangalan, talambuhay at pagmamay-ari ng artikulo. Mananatili sa form ang ibang hindi pa nai-save na pagbabago.'}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" onClick={() => void transfer()} style={{ ...button, background: '#0A44BD', color: '#fff' }}>{busy ? (isEn ? 'Transferring…' : 'Inililipat…') : (isEn ? 'Confirm transfer' : 'Kumpirmahin ang paglipat')}</button>
            <button type="button" onClick={() => setConfirming(false)} style={{ ...button, background: '#fff', color: '#0A44BD' }}>{isEn ? 'Cancel transfer' : 'Kanselahin ang paglipat'}</button>
          </div>
        </div>
      ) : <button type="button" disabled={blocked || !selected} onClick={() => setConfirming(true)} style={{ ...button, background: '#0A44BD', color: '#fff', opacity: selected ? 1 : 0.6 }}>{isEn ? 'Transfer article' : 'Ilipat ang artikulo'}</button>}
      {notice && <p role={notice.error ? 'alert' : 'status'} style={{ marginBottom: 0, fontSize: 13, lineHeight: 1.6, color: notice.error ? '#B71C1C' : '#1B5E20' }}>{notice.text}</p>}
      {notice?.error && !confirming && <button type="button" onClick={() => setRetry(value => value + 1)} style={{ ...button, marginTop: 8, background: '#fff', color: '#0A44BD' }}>{isEn ? 'Retry loading authors' : 'Subukang i-load muli'}</button>}
    </fieldset>
  );
}
