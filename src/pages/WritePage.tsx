import { useAuth, useUser } from '@clerk/react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Footer } from '../components/Footer';
import { ArticleAuthorTransfer } from '../components/ArticleAuthorTransfer';
import { MediaLibraryModal } from '../components/MediaLibraryModal';
import { RichBody } from '../components/RichBody';
import { SiteHeader } from '../components/SiteHeader';
import { CATEGORIES, type CategorySlug } from '../data/articles';
import { clearCachedD1Articles } from '../data/articlesCache';
import type { Lang } from '../data/i18n';
import type { InfoPageSlug } from '../data/infoPages';
import { optimizeImageToWebp } from '../lib/imageToWebp';

const ACCENT = '#0A44BD';
const HAS_CLERK = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

interface D1ArticleRow {
  slug: string;
  category: CategorySlug;
  kicker_en: string;
  title_en: string;
  deck_en: string;
  body_en: string;
  author_name: string;
  photo_url: string;
  status: 'published' | 'draft';
  is_featured?: number;
  is_long_read?: number;
  event_date?: string;
  event_location?: string;
  event_url?: string;
  created_at: string;
}

interface WritePageProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  onBackHome: () => void;
  onOpenCivicTools: () => void;
  onOpenSubmit: (hash?: string) => void;
  onOpenCategory: (slug: CategorySlug) => void;
  onOpenInfo: (slug: InfoPageSlug) => void;
  onOpenArticle: (slug: string) => void;
  onOpenLogin: () => void;
}

function WriteStudio({
  lang,
  onBackHome,
  onOpenArticle,
  onOpenLogin,
}: Pick<WritePageProps, 'lang' | 'onBackHome' | 'onOpenArticle' | 'onOpenLogin'>) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();

  const [articles, setArticles] = useState<D1ArticleRow[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [customSlug, setCustomSlug] = useState('');
  const [originalAuthorName, setOriginalAuthorName] = useState<string>('');
  const [updateAuthor, setUpdateAuthor] = useState(false);
  const [category, setCategory] = useState<CategorySlug>('open-data');
  const [kicker, setKicker] = useState('Open Data · Report');
  const [title, setTitle] = useState('');
  const [deck, setDeck] = useState('');
  const [content, setContent] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [status, setStatus] = useState<'published' | 'draft'>('published');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isLongRead, setIsLongRead] = useState(false);
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [eventUrl, setEventUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [transferringAuthor, setTransferringAuthor] = useState(false);
  const editingSlugRef = useRef(editingSlug);
  editingSlugRef.current = editingSlug;
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'publish' }
    | { type: 'delete'; slug: string; title: string }
    | null
  >(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'write' | 'archive'>('write');
  const [bodyTab, setBodyTab] = useState<'write' | 'preview'>('write');
  const [archiveCategory, setArchiveCategory] = useState<string>('all');
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handledEditParamRef = useRef<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setNotice(null);
    setUploadNote(null);
    setUploadingImage(true);
    try {
      const optimized = await optimizeImageToWebp(file);
      const token = await getToken();
      const form = new FormData();
      form.set('file', optimized.blob, `cover.${optimized.ext}`);
      form.set('filename', title.trim() || file.name);
      const res = await fetch('/api/upload-image', {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: form,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.url) {
        setNotice({
          text: data.error || (isEn ? 'Failed to upload image.' : 'Hindi nai-upload ang larawan.'),
          isError: true,
        });
        return;
      }
      setPhotoUrl(data.url);
      const outKb = Math.max(1, Math.round(optimized.outputBytes / 1024));
      const origKb = Math.max(1, Math.round(optimized.originalBytes / 1024));
      setUploadNote(
        isEn
          ? `Uploaded ${optimized.ext.toUpperCase()} (${outKb} KB, down from ${origKb} KB)`
          : `Nai-upload ang ${optimized.ext.toUpperCase()} (${outKb} KB mula sa ${origKb} KB)`
      );
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : isEn ? 'Could not process image.' : 'Hindi maproseso ang larawan.',
        isError: true,
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const insertFormat = (before: string, after = '', placeholder = '') => {
    const el = bodyRef.current;
    if (!el) {
      setContent((prev) => `${prev}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const selected = content.slice(start, end) || placeholder;
    const next = content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + before.length + selected.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const isEn = lang === 'en';
  const role = String((user?.publicMetadata as { role?: string } | undefined)?.role || '').toLowerCase();
  const isAllowed = role === 'admin' || role === 'editor' || role === 'writer';

  const loadArticles = useCallback(async () => {
    if (!isSignedIn || !isAllowed) return;
    setLoadingList(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/articles?all=1', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = (await res.json()) as { articles?: D1ArticleRow[] };
        setArticles(data.articles ?? []);
      }
    } catch {
      // ignore on plain Vite dev
    } finally {
      setLoadingList(false);
    }
  }, [getToken, isAllowed, isSignedIn]);

  const handleAuthorTransferred = useCallback((slug: string, authorName: string) => {
    if (editingSlugRef.current === slug) {
      setOriginalAuthorName(authorName);
      setUpdateAuthor(false);
    }
    clearCachedD1Articles();
    void loadArticles();
  }, [loadArticles]);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  const resetForm = () => {
    setEditingSlug(null);
    setCustomSlug('');
    setOriginalAuthorName('');
    setUpdateAuthor(false);
    setCategory('open-data');
    setKicker('Open Data · Report');
    setTitle('');
    setDeck('');
    setContent('');
    setPhotoUrl('');
    setStatus('published');
    setIsFeatured(false);
    setIsLongRead(false);
    setEventDate('');
    setEventLocation('');
    setEventUrl('');
    setNotice(null);
    setActiveTab('write');
  };

  const handleSelectArticle = useCallback((art: D1ArticleRow) => {
    setEditingSlug(art.slug);
    setOriginalAuthorName(art.author_name || '');
    setUpdateAuthor(false);
    setCategory(art.category);
    setKicker(art.kicker_en);
    setTitle(art.title_en);
    setDeck(art.deck_en);
    setContent(art.body_en);
    setPhotoUrl(art.photo_url || '');
    setStatus(art.status === 'draft' ? 'draft' : 'published');
    setIsFeatured(Boolean(art.is_featured));
    setIsLongRead(Boolean(art.is_long_read));
    setEventDate(art.event_date || '');
    setEventLocation(art.event_location || '');
    setEventUrl(art.event_url || '');
    setNotice(null);
    setActiveTab('write');
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const editParam = new URLSearchParams(window.location.search).get('edit');
    if (!editParam || articles.length === 0) return;
    if (handledEditParamRef.current === editParam) return;
    const match = articles.find((a) => a.slug === editParam);
    handledEditParamRef.current = editParam;
    if (match) {
      handleSelectArticle(match);
    } else {
      setNotice({
        text: isEn
          ? `Could not find article "${editParam}" to edit.`
          : `Hindi nahanap ang artikulong "${editParam}" para i-edit.`,
        isError: true,
      });
    }
  }, [articles, handleSelectArticle, isEn]);

  useEffect(() => {
    if (!confirmAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !deletingSlug) {
        setConfirmAction(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmAction, saving, deletingSlug]);

  const currentAuthorName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
    user?.primaryEmailAddress?.emailAddress ||
    'CivicTech Journal Newsroom';

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (transferringAuthor) return;
    setNotice(null);
    setConfirmAction({ type: 'publish' });
  };

  const executeSave = async () => {
    if (transferringAuthor) return;
    setNotice(null);
    setSaving(true);
    try {
      const token = await getToken();
      const authorBio = String(
        (user?.unsafeMetadata as { bio?: string } | undefined)?.bio || ''
      ).trim();

      const method = editingSlug ? 'PATCH' : 'POST';
      const res = await fetch('/api/articles', {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          slug: editingSlug ?? (customSlug.trim() || undefined),
          category,
          kicker,
          title,
          deck,
          content,
          updateAuthor: editingSlug ? updateAuthor : true,
          authorName: currentAuthorName,
          authorBio,
          photoUrl,
          status,
          isFeatured,
          isLongRead,
          eventDate: category === 'events' ? eventDate : '',
          eventLocation: category === 'events' ? eventLocation : '',
          eventUrl: category === 'events' ? eventUrl : '',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        slug?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setNotice({
          text:
            data.error ||
            (isEn ? 'Could not save article.' : 'Hindi ma-save ang artikulo.'),
          isError: true,
        });
        return;
      }

      setNotice({
        text: editingSlug
          ? isEn
            ? 'Article updated successfully.'
            : 'Matagumpay na na-update ang artikulo.'
          : status === 'draft'
            ? isEn
              ? 'Draft saved successfully.'
              : 'Matagumpay na na-save ang draft.'
            : isEn
              ? 'Article published successfully!'
              : 'Matagumpay na nai-publish ang artikulo!',
        isError: false,
      });
      clearCachedD1Articles();
      await loadArticles();
      if (!editingSlug) {
        resetForm();
      }
      setConfirmAction(null);
    } catch {
      setNotice({
        text: isEn ? 'Network error saving article.' : 'May error sa pag-save ng artikulo.',
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const executeDelete = async (slug: string) => {
    setNotice(null);
    setDeletingSlug(slug);
    try {
      const token = await getToken();
      const res = await fetch(`/api/articles?slug=${encodeURIComponent(slug)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setNotice({
          text: data.error || (isEn ? 'Could not delete article.' : 'Hindi matanggal ang artikulo.'),
          isError: true,
        });
        return;
      }
      if (editingSlug === slug) resetForm();
      clearCachedD1Articles();
      await loadArticles();
      setConfirmAction(null);
    } catch {
      setNotice({
        text: isEn ? 'Network error deleting article.' : 'May error sa pagtanggal.',
        isError: true,
      });
    } finally {
      setDeletingSlug(null);
    }
  };

  if (!isLoaded) {
    return (
      <p style={{ textAlign: 'center', fontSize: 15, color: '#555', padding: '40px 0' }}>
        {isEn ? 'Loading studio…' : 'Nilo-load ang studio…'}
      </p>
    );
  }

  if (!isSignedIn) {
    return (
      <div style={{ maxWidth: 460, margin: '0 auto', textAlign: 'center', padding: '24px 0' }}>
        <h1 style={{ fontFamily: 'var(--font-sans)', fontSize: 32, fontWeight: 600 }}>
          {isEn ? 'Sign in to access Newsroom Studio' : 'Mag-sign in para sa Newsroom Studio'}
        </h1>
        <button
          type="button"
          onClick={onOpenLogin}
          style={{
            minHeight: 44,
            padding: '0 22px',
            border: 'none',
            background: ACCENT,
            color: '#fff',
            fontWeight: 600,
            fontSize: 14,
            cursor: 'pointer',
          }}
        >
          {isEn ? 'Login / Sign up' : 'Mag-login'}
        </button>
      </div>
    );
  }

  if (!isAllowed) {
    return (
      <div style={{ maxWidth: 520, margin: '0 auto', textAlign: 'center', padding: '24px 0' }}>
        <p
          style={{
            margin: '0 0 8px',
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: '#C62828',
          }}
        >
          {isEn ? 'Access restricted' : 'Limitado ang access'}
        </p>
        <h1 style={{ margin: '0 0 12px', fontFamily: 'var(--font-sans)', fontSize: 30, fontWeight: 600 }}>
          {isEn ? 'Writer, Editor, or Admin role required' : 'Kailangan ng Writer, Editor, o Admin role'}
        </h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: '#555' }}>
          {isEn
            ? 'Ask a BetterGov.ph administrator to set { "role": "writer" }, { "role": "editor" }, or { "role": "admin" } on your Clerk account.'
            : 'Magtanong sa BetterGov.ph admin upang mabigyan ka ng writer, editor, o admin role.'}
        </p>
      </div>
    );
  }

  const labelStyle = {
    display: 'block',
    marginBottom: 6,
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: '0.06em',
    textTransform: 'uppercase' as const,
    color: '#222',
  };

  const inputStyle = {
    width: '100%',
    minHeight: 44,
    padding: '10px 12px',
    border: '1px solid #D4D4D4',
    fontFamily: 'inherit',
    fontSize: 15,
    color: '#111',
    background: '#fff',
    boxSizing: 'border-box' as const,
  };

  return (
    <div>
      <div
        style={{
          paddingBottom: 24,
          borderBottom: '1px solid #E5E5E5',
          marginBottom: 28,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 16,
        }}
      >
        <div>
          <p
            style={{
              margin: '0 0 8px',
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: ACCENT,
            }}
          >
            Newsroom Studio · Role: {role}
          </p>
          <h1
            className="directory-title"
            style={{
              margin: 0,
              fontFamily: 'var(--font-sans)',
              fontSize: 35,
              fontWeight: 600,
              lineHeight: 1.1,
            }}
          >
            {editingSlug
              ? isEn
                ? 'Edit article'
                : 'I-edit ang artikulo'
              : isEn
                ? 'Write an article'
                : 'Sumulat ng artikulo'}
          </h1>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          {editingSlug && (
            <button
              type="button"
              disabled={transferringAuthor}
              onClick={resetForm}
              style={{
                minHeight: 40,
                padding: '0 16px',
                border: '1px solid #111',
                background: '#fff',
                color: '#111',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              + {isEn ? 'New article' : 'Bagong artikulo'}
            </button>
          )}
          <div
            className="write-tabs"
            role="tablist"
            aria-label={isEn ? 'Newsroom mode' : 'Mode ng Newsroom'}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'write'}
              onClick={() => setActiveTab('write')}
              style={{
                minHeight: 40,
                padding: '0 18px',
                border: 'none',
                background: activeTab === 'write' ? ACCENT : '#fff',
                color: activeTab === 'write' ? '#fff' : '#111',
                fontFamily: 'inherit',
                fontSize: 13,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
            >
              {editingSlug
                ? isEn
                  ? 'Editor'
                  : 'Editor'
                : isEn
                  ? 'Write'
                  : 'Sumulat'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'archive'}
              disabled={transferringAuthor}
              onClick={() => setActiveTab('archive')}
              style={{
                minHeight: 40,
                padding: '0 18px',
                border: 'none',
                borderLeft: '1px solid #111',
                background: activeTab === 'archive' ? ACCENT : '#fff',
                color: activeTab === 'archive' ? '#fff' : '#111',
                fontFamily: 'inherit',
                fontSize: 13,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
            >
              {isEn ? `Archive (${articles.length})` : `Arkibo (${articles.length})`}
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'write' ? (
        <form
          onSubmit={handleSave}
          style={{
            maxWidth: 1100,
            margin: '0 auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
              gap: 16,
            }}
          >
            <div>
              <label htmlFor="write-category" style={labelStyle}>
                {isEn ? 'Category' : 'Kategorya'}
              </label>
              <select
                id="write-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as CategorySlug)}
                style={inputStyle}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.label[lang]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="write-status" style={labelStyle}>
                {isEn ? 'Status' : 'Katayuan'}
              </label>
              <select
                id="write-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                style={inputStyle}
              >
                <option value="published">{isEn ? 'Published' : 'Nai-publish'}</option>
                <option value="draft">{isEn ? 'Draft' : 'Draft'}</option>
              </select>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
              gap: 16,
            }}
          >
            <div>
              <label htmlFor="write-kicker" style={labelStyle}>
                {isEn ? 'Kicker / Label' : 'Kicker / Label'}
              </label>
              <input
                id="write-kicker"
                type="text"
                value={kicker}
                onChange={(e) => setKicker(e.target.value)}
                placeholder="Open Data · Feature"
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="write-photo" style={labelStyle}>
                {category === 'videos'
                  ? isEn
                    ? 'Direct video URL'
                    : 'Direktang URL ng video'
                  : isEn
                    ? 'Cover photo URL'
                    : 'URL ng larawan'}
              </label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                <input
                  id="write-photo"
                  type={category === 'videos' ? 'url' : 'text'}
                  inputMode="url"
                  pattern={category === 'videos' ? undefined : String.raw`(?:https?:\/\/[^\s\\]+|\/(?!\/)[^\s\\]*)`}
                  title={isEn ? 'Use an http:// or https:// URL, or a site path starting with /.' : 'Gumamit ng http:// o https:// URL, o path na nagsisimula sa /.'}
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder={
                    category === 'videos'
                      ? 'https://youtube.com/watch?v=... or https://example.com/video.mp4'
                      : '/media/images/photo.webp or https://example.com/photo.jpg'
                  }
                  style={{ ...inputStyle, flex: 1, minWidth: 0 }}
                />
                {category !== 'videos' && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      style={{ display: 'none' }}
                    />
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        flex: 'none',
                        padding: '0 14px',
                        minHeight: 42,
                        border: `1px solid ${ACCENT}`,
                        background: uploadingImage ? '#E8EEF8' : '#fff',
                        color: ACCENT,
                        fontFamily: 'inherit',
                        fontSize: 13,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        cursor: uploadingImage ? 'wait' : 'pointer',
                      }}
                    >
                      {uploadingImage
                        ? isEn
                          ? 'Uploading…'
                          : 'Ina-upload…'
                        : isEn
                          ? 'Upload'
                          : 'Mag-upload'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaOpen(true)}
                      style={{
                        flex: 'none',
                        padding: '0 14px',
                        minHeight: 42,
                        border: '1px solid #111',
                        background: '#fff',
                        color: '#111',
                        fontFamily: 'inherit',
                        fontSize: 13,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        cursor: 'pointer',
                      }}
                    >
                      {isEn ? 'Library' : 'Library'}
                    </button>
                  </>
                )}
              </div>
              {uploadNote && category !== 'videos' && (
                <p style={{ margin: '6px 0 0', fontSize: 12, color: ACCENT, fontWeight: 500 }}>
                  {uploadNote}
                </p>
              )}
            </div>
          </div>

          {category === 'events' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                gap: 16,
                padding: 16,
                background: '#F4F6FA',
                border: '1px solid #D9E2F2',
              }}
            >
              <div>
                <label htmlFor="write-event-date" style={labelStyle}>
                  {isEn ? 'Event Date & Time' : 'Petsa at Oras ng Kaganapan'}
                </label>
                <input
                  id="write-event-date"
                  type="text"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  placeholder="Dec 12, 2026 · 2:00 PM PHT"
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="write-event-location" style={labelStyle}>
                  {isEn ? 'Location / Venue' : 'Lokasyon / Lugar'}
                </label>
                <input
                  id="write-event-location"
                  type="text"
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  placeholder="Makati City / Online (Zoom)"
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="write-event-url" style={labelStyle}>
                  {isEn ? 'Registration / RSVP URL' : 'URL ng Pagpaparehistro'}
                </label>
                <input
                  id="write-event-url"
                  type="url"
                  value={eventUrl}
                  onChange={(e) => setEventUrl(e.target.value)}
                  placeholder="https://lu.ma/civictech-ph"
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="write-title" style={labelStyle}>
              {isEn ? 'Headline *' : 'Pamagat *'}
            </label>
            <input
              id="write-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isEn ? 'Enter article headline…' : 'Ilagay ang pamagat…'}
              style={inputStyle}
            />
          </div>

          <div>
            <label htmlFor="write-slug" style={labelStyle}>
              {isEn ? 'URL Slug (optional)' : 'URL Slug (opsyonal)'}
            </label>
            {editingSlug ? (
              <p
                style={{
                  margin: 0,
                  padding: '10px 12px',
                  border: '1px solid #E5E5E5',
                  background: '#FAFAFA',
                  fontSize: 13,
                  color: '#555',
                  wordBreak: 'break-all',
                }}
              >
                <code>/article/{editingSlug}</code>
              </p>
            ) : (
              <>
                <input
                  id="write-slug"
                  type="text"
                  value={customSlug}
                  onChange={(e) => setCustomSlug(e.target.value)}
                  placeholder={
                    isEn
                      ? 'e.g. 2027-national-budget-cuts (leave blank to auto-generate from headline)'
                      : 'hal. 2027-national-budget-cuts (iwanang blangko para awtomatikong gawin)'
                  }
                  style={inputStyle}
                />
                <p style={{ margin: '5px 0 0', fontSize: 12, color: '#666', wordBreak: 'break-all' }}>
                  {isEn ? 'Preview:' : 'Silip:'}{' '}
                  <code>
                    /article/
                    {(customSlug.trim() || title.trim() || 'your-article-slug')
                      .normalize('NFKD')
                      .replace(/[\u0300-\u036f]/g, '')
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-+|-+$/g, '')
                      .slice(0, 72) || 'story'}
                  </code>
                </p>
              </>
            )}
          </div>

          <div>
            <label htmlFor="write-deck" style={labelStyle}>
              {isEn ? 'Deck / Summary *' : 'Buod *'}
            </label>
            <textarea
              id="write-deck"
              required
              rows={2}
              value={deck}
              onChange={(e) => setDeck(e.target.value)}
              placeholder={isEn ? 'One or two sentences summarizing the story…' : 'Maikling buod ng artikulo…'}
              style={{ ...inputStyle, minHeight: 72, resize: 'vertical' }}
            />
          </div>

          <div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 6,
              }}
            >
              <label htmlFor="write-body" style={{ ...labelStyle, marginBottom: 0 }}>
                {isEn ? 'Body (Markdown supported) *' : 'Nilalaman (May Markdown) *'}
              </label>
              <div style={{ display: 'inline-flex', border: '1px solid #D4D4D4' }}>
                <button
                  type="button"
                  onClick={() => setBodyTab('write')}
                  style={{
                    padding: '4px 10px',
                    border: 'none',
                    background: bodyTab === 'write' ? ACCENT : '#fff',
                    color: bodyTab === 'write' ? '#fff' : '#333',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {isEn ? 'Write' : 'Isulat'}
                </button>
                <button
                  type="button"
                  onClick={() => setBodyTab('preview')}
                  style={{
                    padding: '4px 10px',
                    border: 'none',
                    borderLeft: '1px solid #D4D4D4',
                    background: bodyTab === 'preview' ? ACCENT : '#fff',
                    color: bodyTab === 'preview' ? '#fff' : '#333',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {isEn ? 'Preview' : 'Silipin'}
                </button>
              </div>
            </div>

            {bodyTab === 'write' && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 4,
                  padding: '6px 8px',
                  background: '#F7F8FA',
                  border: '1px solid #DADADA',
                  borderBottom: 'none',
                }}
              >
                {[
                  { label: 'H2', action: () => insertFormat('\n\n## ', '', 'Section heading') },
                  { label: 'H3', action: () => insertFormat('\n\n### ', '', 'Subheading') },
                  { label: 'B', action: () => insertFormat('**', '**', 'bold text'), bold: true },
                  { label: 'I', action: () => insertFormat('*', '*', 'italic text'), italic: true },
                  { label: 'Link', action: () => insertFormat('[', '](https://)', 'link text') },
                  { label: 'Quote', action: () => insertFormat('\n\n> ', '', 'Key takeaway or quote') },
                  { label: '• List', action: () => insertFormat('\n\n- ', '', 'List item') },
                  { label: '1. List', action: () => insertFormat('\n\n1. ', '', 'List item') },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={btn.action}
                    style={{
                      padding: '4px 9px',
                      border: '1px solid #D4D8E0',
                      background: '#fff',
                      color: '#111',
                      fontSize: 12,
                      fontWeight: btn.bold ? 700 : 600,
                      fontStyle: btn.italic ? 'italic' : 'normal',
                      cursor: 'pointer',
                    }}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            )}

            {bodyTab === 'write' ? (
              <textarea
                ref={bodyRef}
                id="write-body"
                required
                rows={12}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={
                  isEn
                    ? 'Write your story here… Use ## for subheadings, **bold**, [links](https://...), > quotes, and - bullet lists.'
                    : 'Isulat ang artikulo rito…'
                }
                style={{ ...inputStyle, minHeight: 240, resize: 'vertical', lineHeight: 1.6 }}
              />
            ) : (
              <div
                className="body"
                style={{
                  minHeight: 240,
                  padding: '20px 22px',
                  border: '1px solid #DADADA',
                  background: '#fff',
                  fontFamily: 'var(--font-sans)',
                  fontSize: 16,
                  lineHeight: 1.65,
                  color: '#1A1A1A',
                }}
              >
                {content.trim() ? (
                  <RichBody blocks={content.split(/\n\n+/)} dropCap />
                ) : (
                  <p style={{ color: '#666', fontFamily: 'var(--font-sans)', fontSize: 14, margin: 0 }}>
                    {isEn ? 'Nothing to preview yet.' : 'Wala pang masisilip.'}
                  </p>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13,
                fontWeight: 600,
                color: '#222',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: ACCENT, cursor: 'pointer' }}
              />
              <span>
                {isEn ? 'Pin as Lead story' : 'I-pin bilang Lead story'}
              </span>
            </label>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13,
                fontWeight: 600,
                color: '#222',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={isLongRead}
                onChange={(e) => setIsLongRead(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: ACCENT, cursor: 'pointer' }}
              />
              <span>
                {isEn ? 'Pin as Long Read' : 'I-pin bilang Long Read'}
              </span>
            </label>

            {editingSlug && (
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#222',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={updateAuthor}
                  onChange={(e) => setUpdateAuthor(e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: ACCENT, cursor: 'pointer' }}
                />
                <span>
                  {isEn
                    ? 'Update author attribution to my name'
                    : 'I-update ang may-akda sa pangalan ko'}
                </span>
              </label>
            )}
          </div>

          {editingSlug && role === 'admin' && (
            <ArticleAuthorTransfer key={editingSlug} slug={editingSlug} title={title}
              currentAuthor={originalAuthorName} lang={lang} disabled={saving}
              getToken={getToken} onBusy={setTransferringAuthor} onTransferred={handleAuthorTransferred} />
          )}

          <div className="write-form-actions" style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <button
              type="submit"
              disabled={saving || transferringAuthor}
              style={{
                minHeight: 46,
                padding: '0 24px',
                border: 'none',
                background: ACCENT,
                color: '#fff',
                fontWeight: 600,
                fontSize: 14,
                cursor: saving ? 'wait' : 'pointer',
                opacity: saving ? 0.7 : 1,
              }}
            >
              {saving
                ? isEn
                  ? 'Saving…'
                  : 'Sine-save…'
                : editingSlug
                  ? isEn
                    ? 'Update article'
                    : 'I-update ang artikulo'
                  : isEn
                    ? 'Publish article'
                    : 'I-publish ang artikulo'}
            </button>
            <button
              type="button"
              disabled={saving || transferringAuthor}
              onClick={() => (editingSlug ? resetForm() : onBackHome())}
              style={{
                minHeight: 46,
                padding: '0 20px',
                border: '1px solid #D4D4D4',
                background: '#fff',
                color: '#111',
                fontWeight: 600,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              {isEn ? 'Cancel' : 'Kanselahin'}
            </button>
            {notice && (
              <span
                role="status"
                className="write-form-notice"
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: notice.isError ? '#C62828' : ACCENT,
                }}
              >
                {notice.text}
              </span>
            )}
          </div>
        </form>
      ) : (
        <section aria-label={isEn ? 'Newsroom Archive' : 'Arkibo ng Newsroom'}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              paddingBottom: 14,
              borderBottom: '2px solid #111',
              marginBottom: 20,
            }}
          >
            <h2
              style={{
                margin: 0,
                fontSize: 12,
                fontWeight: 600,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
              }}
            >
              {isEn ? `Newsroom Archive (${articles.length})` : `Arkibo ng Newsroom (${articles.length})`}
            </h2>
            {articles.length > 0 && (
              <select
                aria-label={isEn ? 'Filter archive by category' : 'Salain ayon sa kategorya'}
                value={archiveCategory}
                onChange={(e) => setArchiveCategory(e.target.value)}
                style={{
                  minWidth: 220,
                  minHeight: 38,
                  padding: '0 10px',
                  border: '1px solid #D4D4D4',
                  background: '#fff',
                  color: '#111',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                <option value="all">
                  {isEn ? `All categories (${articles.length})` : `Lahat ng kategorya (${articles.length})`}
                </option>
                {CATEGORIES.map((cat) => {
                  const count = articles.filter((a) => a.category === cat.slug).length;
                  if (count === 0) return null;
                  return (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.label[lang]} ({count})
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          {loadingList ? (
            <p style={{ fontSize: 14, color: '#666' }}>{isEn ? 'Loading…' : 'Nilo-load…'}</p>
          ) : articles.length === 0 ? (
            <div
              style={{
                padding: 28,
                border: '1px solid #E5E5E5',
                background: '#FAFAFA',
                fontSize: 14,
                color: '#555',
              }}
            >
              {isEn
                ? 'No articles yet. Switch to Write to publish your first story.'
                : 'Wala pang artikulo. Lumipat sa Sumulat upang mag-publish ng unang artikulo.'}
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))',
                gap: 16,
              }}
            >
              {(archiveCategory === 'all'
                ? articles
                : articles.filter((a) => a.category === archiveCategory)
              ).map((art) => (
                <div
                  key={art.slug}
                  style={{
                    padding: '16px 18px',
                    border: editingSlug === art.slug ? `1px solid ${ACCENT}` : '1px solid #E5E5E5',
                    background: editingSlug === art.slug ? '#F4F6FA' : '#fff',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: ACCENT, textTransform: 'uppercase' }}>
                        {art.status}
                        {Boolean(art.is_featured) && (
                          <span style={{ marginLeft: 8, color: '#111', background: '#E8EEF8', padding: '1px 5px' }}>
                            LEAD
                          </span>
                        )}
                        {Boolean(art.is_long_read) && (
                          <span style={{ marginLeft: 6, color: '#111', background: '#F0F0F0', padding: '1px 5px' }}>
                            LONG READ
                          </span>
                        )}
                      </span>
                      <span style={{ fontSize: 11, color: '#666' }}>{art.category}</span>
                    </div>
                    <p
                      style={{
                        margin: '0 0 10px',
                        fontFamily: 'var(--font-sans)',
                        fontSize: 17,
                        fontWeight: 600,
                        lineHeight: 1.25,
                      }}
                    >
                      {art.title_en}
                    </p>
                    <div style={{ display: 'flex', gap: 12, fontSize: 12, fontWeight: 600 }}>
                      <button
                        type="button"
                        onClick={() => handleSelectArticle(art)}
                        style={{
                          padding: 0,
                          border: 'none',
                          background: 'transparent',
                          color: ACCENT,
                          cursor: 'pointer',
                          fontWeight: 600,
                          fontSize: 12,
                        }}
                      >
                        {isEn ? 'Edit' : 'I-edit'}
                      </button>
                      {art.status === 'published' && (
                        <button
                          type="button"
                          onClick={() => onOpenArticle(art.slug)}
                          style={{
                            padding: 0,
                            border: 'none',
                            background: 'transparent',
                            color: '#111',
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontSize: 12,
                          }}
                        >
                          {isEn ? 'View →' : 'Tingnan →'}
                        </button>
                      )}
                      {role === 'admin' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'delete',
                              slug: art.slug,
                              title: art.title_en,
                            })
                          }
                          style={{
                            padding: 0,
                            border: 'none',
                            background: 'transparent',
                            color: '#C62828',
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontSize: 12,
                            marginLeft: 'auto',
                          }}
                        >
                          {isEn ? 'Delete' : 'Tanggalin'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>
      )}

      <MediaLibraryModal
        open={mediaOpen}
        lang={lang}
        currentUrl={photoUrl}
        getToken={getToken}
        onSelect={(url, label) => {
          setPhotoUrl(url);
          setUploadNote(isEn ? `Selected "${label}" from library.` : `Napili ang "${label}" mula sa library.`);
        }}
        onClose={() => setMediaOpen(false)}
      />

      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="write-confirm-title"
          onClick={() => {
            if (!saving && !deletingSlug) setConfirmAction(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(17, 17, 17, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 460,
              background: '#fff',
              border: '2px solid #111',
              padding: 24,
              boxSizing: 'border-box',
              boxShadow: '0 20px 48px rgba(0, 0, 0, 0.2)',
            }}
          >
            <p
              style={{
                margin: '0 0 8px',
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: confirmAction.type === 'delete' ? '#C62828' : ACCENT,
              }}
            >
              {confirmAction.type === 'delete'
                ? isEn
                  ? 'Confirm Deletion'
                  : 'Kumpirmahin ang Pagtanggal'
                : editingSlug
                  ? isEn
                    ? 'Confirm Update'
                    : 'Kumpirmahin ang Pag-update'
                  : status === 'draft'
                    ? isEn
                      ? 'Confirm Draft'
                      : 'Kumpirmahin ang Draft'
                    : isEn
                      ? 'Confirm Publish'
                      : 'Kumpirmahin ang Pag-publish'}
            </p>
            <h2
              id="write-confirm-title"
              style={{
                margin: '0 0 10px',
                fontFamily: 'var(--font-sans)',
                fontSize: 23,
                fontWeight: 600,
                lineHeight: 1.15,
                color: '#111',
              }}
            >
              {confirmAction.type === 'delete'
                ? isEn
                  ? 'Delete this article?'
                  : 'Tanggalin ang artikulong ito?'
                : editingSlug
                  ? isEn
                    ? 'Save changes to this article?'
                    : 'I-save ang mga pagbabago?'
                  : status === 'draft'
                    ? isEn
                      ? 'Save this article as a draft?'
                      : 'I-save ito bilang draft?'
                    : isEn
                      ? 'Publish this article live?'
                      : 'I-publish ang artikulong ito?'}
            </h2>
            {confirmAction.type === 'delete' ? (
              <p style={{ margin: '0 0 20px', fontSize: 14, lineHeight: 1.55, color: '#444' }}>
                {isEn
                  ? `This will permanently remove "${confirmAction.title}" from the database. This action cannot be undone.`
                  : `Permanenteng tatanggalin ang "${confirmAction.title}" sa database. Hindi na ito maibabalik.`}
              </p>
            ) : (
              <div style={{ margin: '0 0 20px', fontSize: 14, lineHeight: 1.55, color: '#444' }}>
                <p style={{ margin: '0 0 8px', color: '#111', fontWeight: 600 }}>
                  {title || (isEn ? '(Untitled)' : '(Walang pamagat)')}
                </p>
                <p style={{ margin: 0, fontSize: 13, color: '#555' }}>
                  {isEn ? 'Status:' : 'Katayuan:'}{' '}
                  <strong style={{ color: '#111', textTransform: 'uppercase' }}>{status}</strong>
                  {' · '}
                  {isEn ? 'Author:' : 'May-akda:'}{' '}
                  <strong style={{ color: '#111' }}>
                    {editingSlug && !updateAuthor
                      ? originalAuthorName || currentAuthorName
                      : currentAuthorName}
                  </strong>
                </p>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                disabled={saving || Boolean(deletingSlug)}
                onClick={() => setConfirmAction(null)}
                style={{
                  minHeight: 42,
                  padding: '0 18px',
                  border: '1px solid #D4D4D4',
                  background: '#fff',
                  color: '#111',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {isEn ? 'Cancel' : 'Kanselahin'}
              </button>
              <button
                type="button"
                disabled={saving || Boolean(deletingSlug)}
                onClick={() => {
                  if (confirmAction.type === 'delete') {
                    void executeDelete(confirmAction.slug);
                  } else {
                    void executeSave();
                  }
                }}
                style={{
                  minHeight: 42,
                  padding: '0 20px',
                  border: 'none',
                  background: confirmAction.type === 'delete' ? '#C62828' : ACCENT,
                  color: '#fff',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: saving || deletingSlug ? 'wait' : 'pointer',
                  opacity: saving || deletingSlug ? 0.7 : 1,
                }}
              >
                {confirmAction.type === 'delete'
                  ? deletingSlug
                    ? isEn
                      ? 'Deleting…'
                      : 'Tinatanggal…'
                    : isEn
                      ? 'Delete permanently'
                      : 'Permanenteng tanggalin'
                  : saving
                    ? isEn
                      ? 'Saving…'
                      : 'Sine-save…'
                    : editingSlug
                      ? isEn
                        ? 'Confirm & Update'
                        : 'Kumpirmahin at I-update'
                      : status === 'draft'
                        ? isEn
                          ? 'Save draft'
                          : 'I-save ang draft'
                        : isEn
                          ? 'Confirm & Publish'
                          : 'Kumpirmahin at I-publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function WritePage({
  lang,
  onLangChange,
  onBackHome,
  onOpenCivicTools,
  onOpenSubmit,
  onOpenCategory,
  onOpenInfo,
  onOpenArticle,
  onOpenLogin,
}: WritePageProps) {
  return (
    <div style={{ fontFamily: 'var(--font-sans)', color: '#111', background: '#fff' }}>
      <SiteHeader
        lang={lang}
        onLangChange={onLangChange}
        onBackHome={onBackHome}
        onOpenCategory={onOpenCategory}
        onOpenCivicTools={onOpenCivicTools}
      />

      <main id="main-content" style={{ maxWidth: 1380, margin: '0 auto', padding: '40px 24px 72px' }}>
        {HAS_CLERK ? (
          <WriteStudio
            lang={lang}
            onBackHome={onBackHome}
            onOpenArticle={onOpenArticle}
            onOpenLogin={onOpenLogin}
          />
        ) : (
          <p style={{ textAlign: 'center', fontSize: 14, color: '#555' }}>
            {lang === 'en'
              ? 'Authentication is not configured in this environment.'
              : 'Hindi pa naka-configure ang authentication sa environment na ito.'}
          </p>
        )}
      </main>

      <Footer
        lang={lang}
        onBackHome={onBackHome}
        onOpenCivicTools={onOpenCivicTools}
        onOpenSubmit={onOpenSubmit}
        onOpenInfo={onOpenInfo}
      />
    </div>
  );
}
