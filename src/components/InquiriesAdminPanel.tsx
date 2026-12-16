import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Lang } from '../data/i18n';

const ACCENT = '#0A44BD';

export type InquiryStatus = 'new' | 'replied' | 'resolved' | 'archived';

export interface ContactInquiry {
  id: number;
  name: string;
  email: string;
  topic: string;
  message: string;
  status: InquiryStatus;
  created_at: string;
  updated_at: string;
}

interface InquiriesAdminPanelProps {
  lang: Lang;
  getToken: () => Promise<string | null>;
}

const STATUS_BADGE: Record<InquiryStatus, { bg: string; fg: string; label: string }> = {
  new: { bg: '#EEF3FC', fg: '#0A44BD', label: 'New' },
  replied: { bg: '#FEF3C7', fg: '#92400E', label: 'Replied' },
  resolved: { bg: '#DCFCE7', fg: '#166534', label: 'Resolved' },
  archived: { bg: '#F3F4F6', fg: '#4B5563', label: 'Archived' },
};

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function InquiriesAdminPanel({ lang, getToken }: InquiriesAdminPanelProps) {
  const isEn = lang === 'en';
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | InquiryStatus>('all');
  const [query, setQuery] = useState('');
  const [savingId, setSavingId] = useState<number | null>(null);

  const loadInquiries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/inquiries', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        inquiries?: ContactInquiry[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || (isEn ? 'Could not load contact inquiries.' : 'Hindi ma-load ang mga mensahe.'));
        return;
      }
      setInquiries(data.inquiries ?? []);
    } catch {
      setError(isEn ? 'Network error loading contact inquiries.' : 'May error sa pag-load.');
    } finally {
      setLoading(false);
    }
  }, [getToken, isEn]);

  useEffect(() => {
    void loadInquiries();
  }, [loadInquiries]);

  const counts = useMemo(() => {
    const map: Record<'all' | InquiryStatus, number> = {
      all: inquiries.length,
      new: 0,
      replied: 0,
      resolved: 0,
      archived: 0,
    };
    for (const item of inquiries) {
      if (item.status in map) map[item.status] += 1;
    }
    return map;
  }, [inquiries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inquiries.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q)
      );
    });
  }, [inquiries, statusFilter, query]);

  const updateInquiryStatus = async (id: number, status: InquiryStatus) => {
    setSavingId(id);
    setNotice(null);
    setError(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/inquiries', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ id, status }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        inquiry?: ContactInquiry;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.inquiry) {
        setError(data.error || (isEn ? 'Could not update inquiry.' : 'Hindi na-update.'));
        return;
      }
      setInquiries((prev) => prev.map((item) => (item.id === id ? data.inquiry! : item)));
      setNotice(isEn ? 'Inquiry updated.' : 'Na-update ang mensahe.');
    } catch {
      setError(isEn ? 'Network error updating inquiry.' : 'May error sa pag-update.');
    } finally {
      setSavingId(null);
    }
  };

  const deleteInquiry = async (item: ContactInquiry) => {
    if (!window.confirm(isEn ? `Delete inquiry from ${item.name}?` : `Tanggalin ang mensahe ni ${item.name}?`)) {
      return;
    }
    setSavingId(item.id);
    setNotice(null);
    setError(null);
    try {
      const token = await getToken();
      const res = await fetch(`/api/inquiries?id=${item.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        setError(isEn ? 'Could not delete inquiry.' : 'Hindi natanggal.');
        return;
      }
      setInquiries((prev) => prev.filter((row) => row.id !== item.id));
      setNotice(isEn ? `Removed inquiry from ${item.name}.` : `Tinanggal ang mensahe ni ${item.name}.`);
    } catch {
      setError(isEn ? 'Network error deleting inquiry.' : 'May error sa pagtanggal.');
    } finally {
      setSavingId(null);
    }
  };

  const handleExportCsv = () => {
    const header = ['ID', 'Name', 'Email', 'Topic', 'Message', 'Status', 'Submitted At'];
    const rows = filtered.map((item) =>
      [item.id, item.name, item.email, item.topic, item.message, item.status, item.created_at]
        .map(csvCell)
        .join(',')
    );
    const csv = [header.map(csvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civictech-inquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      className="profile-section volunteers-panel"
      style={{
        padding: '20px 22px',
        border: '1px solid #E5E5E5',
        borderTop: `2px solid ${ACCENT}`,
        background: '#fff',
        minWidth: 0,
      }}
    >
      <div className="volunteers-toolbar">
        <div className="volunteers-filter-pills" role="tablist" aria-label="Filter inquiry status">
          {(['all', 'new', 'replied', 'resolved', 'archived'] as const).map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(st)}
                style={{
                  padding: '8px 10px',
                  border: 'none',
                  borderBottom: active ? `2px solid ${ACCENT}` : '2px solid transparent',
                  background: 'transparent',
                  color: active ? ACCENT : '#555',
                  fontSize: 13,
                  fontWeight: active ? 700 : 500,
                  textTransform: 'capitalize',
                  cursor: 'pointer',
                }}
              >
                {st} ({counts[st]})
              </button>
            );
          })}
        </div>

        <div className="volunteers-search-row">
          <input
            type="search"
            className="volunteers-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isEn ? 'Search name, email, topic…' : 'Maghanap ng pangalan o paksa…'}
          />
          <button
            type="button"
            className="volunteers-export-btn"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            style={{
              minHeight: 36,
              padding: '0 12px',
              border: '1px solid #111',
              background: '#fff',
              color: '#111',
              fontSize: 12,
              fontWeight: 600,
              cursor: filtered.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            {isEn ? 'Export CSV' : 'I-export ang CSV'}
          </button>
        </div>
      </div>

      {notice && (
        <p style={{ margin: '0 0 12px', fontSize: 13, color: '#166534', fontWeight: 600 }}>
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" style={{ margin: '0 0 12px', fontSize: 13, color: '#B42318', fontWeight: 600 }}>
          {error}
        </p>
      )}

      {loading ? (
        <p style={{ margin: 0, fontSize: 13, color: '#666' }}>
          {isEn ? 'Loading contact inquiries…' : 'Nilo-load ang mga mensahe…'}
        </p>
      ) : filtered.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: '#666' }}>
          {isEn ? 'No contact inquiries match this filter.' : 'Walang tugmang mensahe.'}
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filtered.map((item) => {
            const badge = STATUS_BADGE[item.status] ?? STATUS_BADGE.new;
            return (
              <div key={item.id} className="volunteers-card">
                <div className="volunteers-card-header">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 16, color: '#111', overflowWrap: 'anywhere' }}>
                        {item.name}
                      </strong>
                      <span
                        style={{
                          padding: '2px 8px',
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          background: badge.bg,
                          color: badge.fg,
                        }}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div
                      style={{
                        marginTop: 4,
                        fontSize: 13,
                        color: '#444',
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '4px 12px',
                      }}
                    >
                      <a
                        href={`mailto:${item.email}?subject=${encodeURIComponent(`Re: ${item.topic}`)}`}
                        style={{ color: ACCENT, fontWeight: 600, overflowWrap: 'anywhere' }}
                      >
                        {item.email}
                      </a>
                      <span style={{ color: '#666' }}>{item.created_at}</span>
                    </div>
                  </div>

                  <div className="volunteers-card-actions">
                    <select
                      aria-label={`Status for ${item.name}`}
                      value={item.status}
                      disabled={savingId === item.id}
                      onChange={(e) =>
                        void updateInquiryStatus(item.id, e.target.value as InquiryStatus)
                      }
                      style={{
                        minHeight: 32,
                        padding: '0 8px',
                        border: '1px solid #D4D4D4',
                        background: '#fff',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <option value="new">New</option>
                      <option value="replied">Replied</option>
                      <option value="resolved">Resolved</option>
                      <option value="archived">Archived</option>
                    </select>
                    <button
                      type="button"
                      disabled={savingId === item.id}
                      onClick={() => void deleteInquiry(item)}
                      style={{
                        minHeight: 32,
                        padding: '0 10px',
                        border: '1px solid #E5C2C2',
                        background: '#fff',
                        color: '#B42318',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {isEn ? 'Delete' : 'Tanggalin'}
                    </button>
                  </div>
                </div>

                <div style={{ fontSize: 12, fontWeight: 600, color: '#333' }}>
                  {isEn ? 'Topic:' : 'Paksa:'}{' '}
                  <span style={{ fontWeight: 500, color: '#555' }}>{item.topic}</span>
                </div>

                <p
                  style={{
                    margin: 0,
                    fontSize: 14,
                    lineHeight: 1.55,
                    color: '#222',
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {item.message}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
