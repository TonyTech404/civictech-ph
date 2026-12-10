import { useEffect, useState } from 'react';
import type { Lang } from '../data/i18n';

const ACCENT = '#0A44BD';

interface MediaItem {
  url: string;
  label: string;
  source: 'r2' | 'stock';
  size?: number;
  uploadedAt?: string;
}

const STOCK_MEDIA: MediaItem[] = [
  { url: '/images/congress-session.jpg', label: 'Congress Session · House / Senate', source: 'stock' },
  { url: '/images/manila-city-hall.jpg', label: 'Manila City Hall · Local Government', source: 'stock' },
  { url: '/images/digital-services.jpg', label: 'Digital Services · Tech & Data', source: 'stock' },
  { url: '/images/election-observers.jpg', label: 'Election Observers · Civic Oversight', source: 'stock' },
  { url: '/images/manila-transit.jpg', label: 'Manila Transit · Public Infrastructure', source: 'stock' },
];

interface MediaLibraryModalProps {
  open: boolean;
  lang: Lang;
  currentUrl: string;
  getToken: () => Promise<string | null>;
  onSelect: (url: string, label: string) => void;
  onClose: () => void;
}

export function MediaLibraryModal({
  open,
  lang,
  currentUrl,
  getToken,
  onSelect,
  onClose,
}: MediaLibraryModalProps) {
  const isEn = lang === 'en';
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'r2' | 'stock'>('all');
  const [r2Items, setR2Items] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const token = await getToken();
        const res = await fetch('/api/media', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          items?: Array<{ url: string; label: string; size?: number; uploadedAt?: string }>;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !data.ok) {
          setError(data.error || (isEn ? 'Could not load uploaded media.' : 'Hindi ma-load ang mga larawan.'));
          return;
        }
        setR2Items(
          (data.items ?? []).map((item) => ({
            url: item.url,
            label: item.label,
            source: 'r2',
            size: item.size,
            uploadedAt: item.uploadedAt,
          }))
        );
      } catch {
        if (active) {
          setError(isEn ? 'Could not reach media library.' : 'Hindi maabot ang media library.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [open, getToken, isEn]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const allItems = [...r2Items, ...STOCK_MEDIA];
  const q = query.trim().toLowerCase();
  const filtered = allItems.filter((item) => {
    if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
    if (!q) return true;
    return item.label.toLowerCase().includes(q) || item.url.toLowerCase().includes(q);
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-library-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(17, 17, 17, 0.58)',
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
          maxWidth: 880,
          maxHeight: '86vh',
          background: '#fff',
          border: '2px solid #111',
          boxShadow: '0 24px 56px rgba(0, 0, 0, 0.24)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #E5E5E5',
            background: '#FAFAFA',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flex: 'none',
          }}
        >
          <div>
            <p
              style={{
                margin: '0 0 2px',
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: ACCENT,
              }}
            >
              {isEn ? 'Reusable Newsroom Assets' : 'Mga Magagamit na Larawan'}
            </p>
            <h2
              id="media-library-title"
              style={{
                margin: 0,
                fontFamily: 'var(--font-sans)',
                fontSize: 20,
                fontWeight: 600,
                color: '#111',
              }}
            >
              {isEn ? 'Media Library' : 'Library ng Larawan'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              minHeight: 36,
              padding: '0 14px',
              border: '1px solid #D4D4D4',
              background: '#fff',
              color: '#111',
              fontFamily: 'inherit',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {isEn ? 'Close' : 'Isara'}
          </button>
        </div>

        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid #EAEAEA',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            alignItems: 'center',
            justifyContent: 'space-between',
            flex: 'none',
          }}
        >
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isEn ? 'Search images by name…' : 'Maghanap ng larawan…'}
            style={{
              flex: '1 1 220px',
              minHeight: 38,
              padding: '0 12px',
              border: '1px solid #D4D4D4',
              fontFamily: 'inherit',
              fontSize: 13,
              boxSizing: 'border-box',
            }}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {(
              [
                { id: 'all', label: isEn ? `All (${allItems.length})` : `Lahat (${allItems.length})` },
                { id: 'r2', label: isEn ? `Uploaded (${r2Items.length})` : `Na-upload (${r2Items.length})` },
                { id: 'stock', label: isEn ? `Stock (${STOCK_MEDIA.length})` : `Stock (${STOCK_MEDIA.length})` },
              ] as const
            ).map((tab) => {
              const selected = sourceFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSourceFilter(tab.id)}
                  style={{
                    minHeight: 34,
                    padding: '0 12px',
                    border: selected ? `1px solid ${ACCENT}` : '1px solid #D4D4D4',
                    background: selected ? ACCENT : '#fff',
                    color: selected ? '#fff' : '#333',
                    fontFamily: 'inherit',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ padding: 20, overflowY: 'auto', flex: '1 1 auto' }}>
          {error && (
            <p style={{ margin: '0 0 12px', fontSize: 13, color: '#B45309', fontWeight: 500 }}>
              {error}
            </p>
          )}
          {loading && r2Items.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: '#666' }}>
              {isEn ? 'Loading media library…' : 'Nilo-load ang mga larawan…'}
            </p>
          ) : filtered.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: '#666' }}>
              {isEn ? 'No matching images found.' : 'Walang nahanap na larawan.'}
            </p>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 210px), 1fr))',
                gap: 14,
              }}
            >
              {filtered.map((item) => {
                const isSelected = currentUrl.trim() === item.url;
                return (
                  <button
                    key={item.url}
                    type="button"
                    onClick={() => {
                      onSelect(item.url, item.label);
                      onClose();
                    }}
                    style={{
                      padding: 0,
                      border: isSelected ? `2px solid ${ACCENT}` : '1px solid #E5E5E5',
                      background: isSelected ? '#F4F6FA' : '#fff',
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        aspectRatio: '16 / 9',
                        background: '#F0F2F5',
                        overflow: 'hidden',
                      }}
                    >
                      <img
                        src={item.url}
                        alt={item.label}
                        loading="lazy"
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          display: 'block',
                        }}
                      />
                    </div>
                    <div style={{ padding: '10px 12px' }}>
                      <p
                        style={{
                          margin: '0 0 4px',
                          fontSize: 12,
                          fontWeight: 600,
                          color: '#111',
                          lineHeight: 1.3,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.label}
                      </p>
                      <p style={{ margin: 0, fontSize: 11, color: '#666', textTransform: 'uppercase' }}>
                        {item.source === 'r2' ? 'R2 Upload' : 'Newsroom Stock'}
                        {item.size ? ` · ${Math.max(1, Math.round(item.size / 1024))} KB` : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
