import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Lang } from '../data/i18n';
import { STATUSES, type DirectoryEntry, type EntryKind, type Status } from '../data/schema';
import { SECTORS, type Sector } from '../data/sectors';

export interface DirectorySubmissionItem {
  id: string;
  action: 'create' | 'update';
  targetSlug: string;
  kind: EntryKind;
  payload: Record<string, unknown>;
  changeNote: string;
  submitterName: string;
  submitterEmail: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy: string;
  reviewNote: string;
  createdAt: string;
}

interface DirectoryAdminPanelProps {
  lang: Lang;
  role: string;
  getToken: () => Promise<string | null>;
  editingEntry: DirectoryEntry | null;
  showCreateForm: boolean;
  onCloseForm: () => void;
  onReloadDirectory: () => Promise<void>;
}

const ACCENT = '#0A44BD';

export function DirectoryAdminPanel({
  lang,
  role,
  getToken,
  editingEntry,
  showCreateForm,
  onCloseForm,
  onReloadDirectory,
}: DirectoryAdminPanelProps) {
  const isEn = lang === 'en';
  const isAdmin = role === 'admin';
  const [submissions, setSubmissions] = useState<DirectorySubmissionItem[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [subError, setSubError] = useState('');
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const [kind, setKind] = useState<EntryKind>('project');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [status, setStatus] = useState<Status>('beta');
  const [sector, setSector] = useState<Sector>(SECTORS[0]);
  const [website, setWebsite] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [license, setLicense] = useState('');
  const [tags, setTags] = useState('');
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState('');

  useEffect(() => {
    if (editingEntry) {
      setKind(editingEntry.kind);
      setTitle(editingEntry.title);
      setSummary(editingEntry.summary);
      setStatus(editingEntry.status);
      setSector(editingEntry.sectors[0] ?? SECTORS[0]);
      setWebsite(editingEntry.website ?? '');
      setRepoUrl(editingEntry.repoUrl ?? '');
      setLicense(editingEntry.license ?? '');
      setTags(editingEntry.tags.join(', '));
      setFormMsg('');
    } else if (showCreateForm) {
      setKind('project');
      setTitle('');
      setSummary('');
      setStatus('beta');
      setSector(SECTORS[0]);
      setWebsite('');
      setRepoUrl('');
      setLicense('');
      setTags('');
      setFormMsg('');
    }
  }, [editingEntry, showCreateForm]);

  const loadSubmissions = useCallback(async () => {
    setLoadingSubs(true);
    setSubError('');
    try {
      const token = await getToken();
      const res = await fetch('/api/directory?submissions=1', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        submissions?: DirectorySubmissionItem[];
      };
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setSubmissions(data.submissions ?? []);
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Failed to load submissions.');
    } finally {
      setLoadingSubs(false);
    }
  }, [getToken]);

  useEffect(() => {
    void loadSubmissions();
  }, [loadSubmissions]);

  const handleDecision = async (submissionId: string, decision: 'approve' | 'reject') => {
    setReviewingId(submissionId);
    setSubError('');
    try {
      const token = await getToken();
      const res = await fetch('/api/directory', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ submissionId, decision }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      await Promise.all([loadSubmissions(), onReloadDirectory()]);
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Could not process submission.');
    } finally {
      setReviewingId(null);
    }
  };

  const handleSaveEntry = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormMsg('');
    try {
      const token = await getToken();
      const isEdit = Boolean(editingEntry);
      const res = await fetch('/api/directory', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          ...(isEdit ? { slug: editingEntry!.slug } : { action: 'create' }),
          kind,
          title: title.trim(),
          summary: summary.trim(),
          status,
          sectors: [sector],
          website: website.trim(),
          repoUrl: repoUrl.trim(),
          license: license.trim(),
          tags: tags.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      await onReloadDirectory();
      onCloseForm();
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const pending = submissions.filter((s) => s.status === 'pending');

  return (
    <div style={{ marginBottom: 28 }}>
      {(showCreateForm || editingEntry) && (
        <form
          onSubmit={handleSaveEntry}
          style={{
            border: '2px solid #111',
            background: '#FAFAFA',
            padding: 20,
            marginBottom: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>
              {editingEntry
                ? isEn
                  ? `Edit "${editingEntry.title}"`
                  : `I-edit ang "${editingEntry.title}"`
                : isEn
                  ? 'Add Civic Tech Tool or CSO (Direct)'
                  : 'Magdagdag ng Civic Tech Tool o CSO'}
            </h2>
            <button
              type="button"
              onClick={onCloseForm}
              style={{ border: '1px solid #CCC', background: '#fff', padding: '4px 10px', cursor: 'pointer', fontSize: 12 }}
            >
              {isEn ? 'Cancel' : 'Kanselahin'}
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
            <label style={{ fontSize: 12, fontWeight: 600 }}>
              {isEn ? 'Type' : 'Uri'}
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as EntryKind)}
                style={{ display: 'block', width: '100%', minHeight: 38, marginTop: 4, padding: '0 8px' }}
              >
                <option value="project">Civic Tech Project</option>
                <option value="cso">Civil Society Organization (CSO)</option>
              </select>
            </label>
            <label style={{ fontSize: 12, fontWeight: 600 }}>
              {isEn ? 'Status' : 'Status'}
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as Status)}
                style={{ display: 'block', width: '100%', minHeight: 38, marginTop: 4, padding: '0 8px' }}
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ fontSize: 12, fontWeight: 600 }}>
              {isEn ? 'Sector' : 'Sektor'}
              <select
                value={sector}
                onChange={(e) => setSector(e.target.value as Sector)}
                style={{ display: 'block', width: '100%', minHeight: 38, marginTop: 4, padding: '0 8px' }}
              >
                {SECTORS.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label style={{ fontSize: 12, fontWeight: 600 }}>
            {isEn ? 'Name / Title' : 'Pangalan'}
            <input
              required
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{ display: 'block', width: '100%', minHeight: 38, marginTop: 4, padding: '0 10px', boxSizing: 'border-box' }}
            />
          </label>

          <label style={{ fontSize: 12, fontWeight: 600 }}>
            {isEn ? 'Summary' : 'Buod'}
            <textarea
              required
              rows={2}
              maxLength={240}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              style={{ display: 'block', width: '100%', marginTop: 4, padding: 10, boxSizing: 'border-box' }}
            />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
            <label style={{ fontSize: 12, fontWeight: 600 }}>
              Website
              <input
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://..."
                style={{ display: 'block', width: '100%', minHeight: 38, marginTop: 4, padding: '0 10px', boxSizing: 'border-box' }}
              />
            </label>
            <label style={{ fontSize: 12, fontWeight: 600 }}>
              Repository
              <input
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/..."
                style={{ display: 'block', width: '100%', minHeight: 38, marginTop: 4, padding: '0 10px', boxSizing: 'border-box' }}
              />
            </label>
            <label style={{ fontSize: 12, fontWeight: 600 }}>
              License
              <input
                maxLength={40}
                value={license}
                onChange={(e) => setLicense(e.target.value)}
                placeholder="MIT"
                style={{ display: 'block', width: '100%', minHeight: 38, marginTop: 4, padding: '0 10px', boxSizing: 'border-box' }}
              />
            </label>
          </div>

          <label style={{ fontSize: 12, fontWeight: 600 }}>
            Tags (comma-separated)
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Open Data, Budget"
              style={{ display: 'block', width: '100%', minHeight: 38, marginTop: 4, padding: '0 10px', boxSizing: 'border-box' }}
            />
          </label>

          {formMsg && <p style={{ margin: 0, fontSize: 12, color: '#991B1B' }}>{formMsg}</p>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="submit"
              disabled={saving}
              style={{
                minHeight: 38,
                padding: '0 18px',
                border: 0,
                background: ACCENT,
                color: '#fff',
                fontWeight: 600,
                fontSize: 13,
                cursor: saving ? 'wait' : 'pointer',
              }}
            >
              {saving ? 'Saving...' : isEn ? 'Save directly' : 'Direktang i-save'}
            </button>
          </div>
        </form>
      )}

      {(pending.length > 0 || loadingSubs || subError) && (
        <div style={{ border: '1px solid #D4D4D4', background: '#fff', padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h3 style={{ margin: 0, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              {isEn ? `Pending Directory Submissions (${pending.length})` : `Mga Nakabinbing Isinumite (${pending.length})`}
            </h3>
            <button
              type="button"
              onClick={() => void loadSubmissions()}
              disabled={loadingSubs}
              style={{ border: '1px solid #CCC', background: '#fff', padding: '4px 10px', fontSize: 12, cursor: 'pointer' }}
            >
              {loadingSubs ? '...' : isEn ? 'Refresh' : 'I-refresh'}
            </button>
          </div>
          {subError && <p style={{ margin: '0 0 8px', fontSize: 12, color: '#991B1B' }}>{subError}</p>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {pending.map((sub) => (
              <div
                key={sub.id}
                style={{
                  border: '1px solid #E5E5E5',
                  padding: 12,
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div style={{ flex: '1 1 280px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: ACCENT }}>
                    {sub.action === 'create' ? 'New Entry' : `Change Request → ${sub.targetSlug}`} · {sub.kind}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>
                    {String(sub.payload.title || sub.targetSlug)}
                  </div>
                  {typeof sub.payload.summary === 'string' && sub.payload.summary && (
                    <div style={{ fontSize: 12, color: '#444', marginTop: 2 }}>{sub.payload.summary}</div>
                  )}
                  {sub.changeNote && (
                    <div style={{ fontSize: 12, color: '#444', marginTop: 2 }}>
                      <strong>Note:</strong> {sub.changeNote}
                    </div>
                  )}
                </div>
                {isAdmin ? (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      disabled={reviewingId === sub.id}
                      onClick={() => void handleDecision(sub.id, 'approve')}
                      style={{
                        minHeight: 32,
                        padding: '0 12px',
                        border: 0,
                        background: ACCENT,
                        color: '#fff',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {isEn ? 'Approve' : 'Aprubahan'}
                    </button>
                    <button
                      type="button"
                      disabled={reviewingId === sub.id}
                      onClick={() => void handleDecision(sub.id, 'reject')}
                      style={{
                        minHeight: 32,
                        padding: '0 12px',
                        border: '1px solid #D4D4D4',
                        background: '#fff',
                        color: '#991B1B',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {isEn ? 'Reject' : 'Tanggihan'}
                    </button>
                  </div>
                ) : (
                  <span style={{ fontSize: 11, color: '#666' }}>Awaiting admin approval</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
