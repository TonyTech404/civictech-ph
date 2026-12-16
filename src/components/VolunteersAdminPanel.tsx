import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Lang } from '../data/i18n';

const ACCENT = '#0A44BD';

export type VolunteerStatus = 'new' | 'contacted' | 'onboarded' | 'archived';

export interface VolunteerSignup {
  id: number;
  name: string;
  email: string;
  roles: string;
  location: string;
  background: string;
  availability: string;
  status: VolunteerStatus;
  admin_notes: string;
  created_at: string;
  updated_at: string;
}

interface VolunteersAdminPanelProps {
  lang: Lang;
  getToken: () => Promise<string | null>;
}

const STATUS_BADGE: Record<VolunteerStatus, { bg: string; fg: string; label: string }> = {
  new: { bg: '#EEF3FC', fg: '#0A44BD', label: 'New' },
  contacted: { bg: '#FEF3C7', fg: '#92400E', label: 'Contacted' },
  onboarded: { bg: '#DCFCE7', fg: '#166534', label: 'Onboarded' },
  archived: { bg: '#F3F4F6', fg: '#4B5563', label: 'Archived' },
};

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function VolunteersAdminPanel({ lang, getToken }: VolunteersAdminPanelProps) {
  const isEn = lang === 'en';
  const [volunteers, setVolunteers] = useState<VolunteerSignup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | VolunteerStatus>('all');
  const [query, setQuery] = useState('');
  const [notesDraft, setNotesDraft] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  const loadVolunteers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/volunteers', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        volunteers?: VolunteerSignup[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || (isEn ? 'Could not load volunteer signups.' : 'Hindi ma-load ang mga nagboluntaryo.'));
        return;
      }
      const list = data.volunteers ?? [];
      setVolunteers(list);
      const nextNotes: Record<number, string> = {};
      for (const v of list) nextNotes[v.id] = v.admin_notes || '';
      setNotesDraft(nextNotes);
    } catch {
      setError(isEn ? 'Network error loading volunteer signups.' : 'May error sa pag-load.');
    } finally {
      setLoading(false);
    }
  }, [getToken, isEn]);

  useEffect(() => {
    void loadVolunteers();
  }, [loadVolunteers]);

  const counts = useMemo(() => {
    const map: Record<'all' | VolunteerStatus, number> = {
      all: volunteers.length,
      new: 0,
      contacted: 0,
      onboarded: 0,
      archived: 0,
    };
    for (const v of volunteers) {
      if (v.status in map) map[v.status] += 1;
    }
    return map;
  }, [volunteers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return volunteers.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.email.toLowerCase().includes(q) ||
        v.roles.toLowerCase().includes(q) ||
        v.location.toLowerCase().includes(q) ||
        v.background.toLowerCase().includes(q)
      );
    });
  }, [volunteers, statusFilter, query]);

  const updateVolunteer = async (
    id: number,
    patch: { status?: VolunteerStatus; adminNotes?: string }
  ) => {
    setSavingId(id);
    setNotice(null);
    setError(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/volunteers', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ id, ...patch }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        volunteer?: VolunteerSignup;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.volunteer) {
        setError(data.error || (isEn ? 'Could not update volunteer.' : 'Hindi na-update.'));
        return;
      }
      setVolunteers((prev) => prev.map((v) => (v.id === id ? data.volunteer! : v)));
      setNotesDraft((prev) => ({ ...prev, [id]: data.volunteer!.admin_notes || '' }));
      setNotice(isEn ? 'Volunteer record updated.' : 'Na-update ang tala.');
    } catch {
      setError(isEn ? 'Network error updating volunteer.' : 'May error sa pag-update.');
    } finally {
      setSavingId(null);
    }
  };

  const deleteVolunteer = async (v: VolunteerSignup) => {
    if (!window.confirm(isEn ? `Delete signup from ${v.name}?` : `Tanggalin ang aplikasyon ni ${v.name}?`)) {
      return;
    }
    setSavingId(v.id);
    setNotice(null);
    setError(null);
    try {
      const token = await getToken();
      const res = await fetch(`/api/volunteers?id=${v.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        setError(isEn ? 'Could not delete record.' : 'Hindi natanggal.');
        return;
      }
      setVolunteers((prev) => prev.filter((item) => item.id !== v.id));
      setNotice(isEn ? `Removed ${v.name}.` : `Tinanggal si ${v.name}.`);
    } catch {
      setError(isEn ? 'Network error deleting record.' : 'May error sa pagtanggal.');
    } finally {
      setSavingId(null);
    }
  };

  const handleExportCsv = () => {
    const header = ['ID', 'Name', 'Email', 'Roles', 'Location', 'Availability', 'Background', 'Status', 'Admin Notes', 'Submitted At'];
    const rows = filtered.map((v) =>
      [
        v.id,
        v.name,
        v.email,
        v.roles,
        v.location,
        v.availability,
        v.background,
        v.status,
        v.admin_notes,
        v.created_at,
      ]
        .map(csvCell)
        .join(',')
    );
    const csv = [header.map(csvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civictech-volunteers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      className="profile-section"
      style={{
        padding: '20px 22px',
        border: '1px solid #E5E5E5',
        borderTop: `2px solid ${ACCENT}`,
        background: '#fff',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 14,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(['all', 'new', 'contacted', 'onboarded', 'archived'] as const).map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                style={{
                  padding: '6px 11px',
                  border: active ? `1px solid ${ACCENT}` : '1px solid #D4D4D4',
                  background: active ? '#EEF3FC' : '#fff',
                  color: active ? ACCENT : '#333',
                  fontSize: 12,
                  fontWeight: 600,
                  textTransform: 'capitalize',
                  cursor: 'pointer',
                }}
              >
                {st} ({counts[st]})
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isEn ? 'Search name, email, beat…' : 'Maghanap ng pangalan o email…'}
            style={{
              minHeight: 34,
              padding: '0 10px',
              border: '1px solid #D4D4D4',
              fontFamily: 'inherit',
              fontSize: 13,
              minWidth: 210,
            }}
          />
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            style={{
              minHeight: 34,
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
          {isEn ? 'Loading volunteer signups…' : 'Nilo-load ang mga nagboluntaryo…'}
        </p>
      ) : filtered.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: '#666' }}>
          {isEn ? 'No volunteer applications match this filter.' : 'Walang tugmang aplikasyon.'}
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filtered.map((v) => {
            const badge = STATUS_BADGE[v.status] ?? STATUS_BADGE.new;
            const noteVal = notesDraft[v.id] ?? v.admin_notes ?? '';
            const noteChanged = noteVal !== (v.admin_notes || '');
            return (
              <div
                key={v.id}
                style={{
                  padding: '16px 18px',
                  border: '1px solid #E5E5E5',
                  background: '#FAFAFA',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 16, color: '#111' }}>{v.name}</strong>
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
                    <div style={{ marginTop: 4, fontSize: 13, color: '#444', display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
                      <a href={`mailto:${v.email}`} style={{ color: ACCENT, fontWeight: 600 }}>
                        {v.email}
                      </a>
                      {v.location && <span>📍 {v.location}</span>}
                      {v.availability && <span>🕒 {v.availability}</span>}
                      <span style={{ color: '#666' }}>{v.created_at}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <select
                      aria-label={`Status for ${v.name}`}
                      value={v.status}
                      disabled={savingId === v.id}
                      onChange={(e) =>
                        void updateVolunteer(v.id, { status: e.target.value as VolunteerStatus })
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
                      <option value="contacted">Contacted</option>
                      <option value="onboarded">Onboarded</option>
                      <option value="archived">Archived</option>
                    </select>
                    <button
                      type="button"
                      disabled={savingId === v.id}
                      onClick={() => void deleteVolunteer(v)}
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
                  {isEn ? 'Roles:' : 'Mga Papel:'}{' '}
                  <span style={{ fontWeight: 500, color: '#555' }}>{v.roles}</span>
                </div>

                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: '#222', whiteSpace: 'pre-wrap' }}>
                  {v.background}
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 4 }}>
                  <input
                    type="text"
                    value={noteVal}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({ ...prev, [v.id]: e.target.value }))
                    }
                    placeholder={isEn ? 'Add internal admin notes…' : 'Magdagdag ng tala ng admin…'}
                    style={{
                      flex: '1 1 240px',
                      minHeight: 34,
                      padding: '0 10px',
                      border: '1px solid #D4D4D4',
                      background: '#fff',
                      fontFamily: 'inherit',
                      fontSize: 13,
                    }}
                  />
                  <button
                    type="button"
                    disabled={savingId === v.id || !noteChanged}
                    onClick={() => void updateVolunteer(v.id, { adminNotes: noteVal })}
                    style={{
                      minHeight: 34,
                      padding: '0 12px',
                      border: 'none',
                      background: noteChanged ? ACCENT : '#D4D8E0',
                      color: '#fff',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: noteChanged ? 'pointer' : 'default',
                    }}
                  >
                    {isEn ? 'Save note' : 'I-save'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
