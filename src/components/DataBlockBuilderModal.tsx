import { useState } from 'react';
import type { Lang } from '../data/i18n';
import { RichBody, type ChartType } from './RichBody';

export type BuilderMode = 'table' | 'chart';

interface DataBlockBuilderModalProps {
  mode: BuilderMode;
  lang: Lang;
  onInsert: (markdown: string) => void;
  onClose: () => void;
}

const ACCENT = '#0A44BD';

function sanitizeCell(val: string): string {
  return val.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export function DataBlockBuilderModal({
  mode,
  lang,
  onInsert,
  onClose,
}: DataBlockBuilderModalProps) {
  const isEn = lang === 'en';

  // Table state (spreadsheet grid)
  const [headers, setHeaders] = useState<string[]>(['Category', 'House GAB', 'Senate']);
  const [rows, setRows] = useState<string[][]>([
    ['Hard Pork', '₱695.2B', '₱677.7B'],
    ['Soft Pork', '₱209.5B', '₱133.5B'],
  ]);
  const [pasteRaw, setPasteRaw] = useState('');

  // Chart state
  const [chartType, setChartType] = useState<ChartType>('bar');
  const [chartTitle, setChartTitle] = useState('2027 Budget Red Flags (₱ Billions)');
  const [chartUnit, setChartUnit] = useState('₱B');
  const [chartItems, setChartItems] = useState<Array<{ label: string; value: string }>>([
    { label: 'House GAB', value: '1059.7' },
    { label: 'Senate Version', value: '261.4' },
  ]);

  const buildTableMarkdown = () => {
    const cleanHeaders = headers.map((h, i) => sanitizeCell(h) || `Col ${i + 1}`);
    const sep = cleanHeaders.map(() => '---').join(' | ');
    const headerLine = `| ${cleanHeaders.join(' | ')} |`;
    const sepLine = `| ${sep} |`;
    const bodyLines = rows.map((r) => {
      const cells = cleanHeaders.map((_, i) => sanitizeCell(r[i] ?? ''));
      return `| ${cells.join(' | ')} |`;
    });
    return `\n\n${[headerLine, sepLine, ...bodyLines].join('\n')}\n\n`;
  };

  const buildChartMarkdown = () => {
    const lines = [
      '```chart',
      `type: ${chartType}`,
      ...(chartTitle.trim() ? [`title: ${chartTitle.trim()}`] : []),
      ...(chartUnit.trim() ? [`unit: ${chartUnit.trim()}`] : []),
      ...chartItems
        .filter((it) => it.label.trim() && it.value.trim())
        .map((it) => `${it.label.replace(/:/g, ' -').trim()}: ${it.value.trim()}`),
      '```',
    ];
    return `\n\n${lines.join('\n')}\n\n`;
  };

  const handleParsePaste = () => {
    const rawLines = pasteRaw
      .trim()
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (rawLines.length < 2) return;
    const delimiter = rawLines[0].includes('\t') ? '\t' : ',';
    const parsed = rawLines.map((l) => l.split(delimiter).map((c) => c.trim()));
    const colCount = Math.max(...parsed.map((r) => r.length), 1);
    setHeaders(Array.from({ length: colCount }, (_, i) => parsed[0][i] || `Col ${i + 1}`));
    setRows(parsed.slice(1).map((r) => Array.from({ length: colCount }, (_, i) => r[i] ?? '')));
    setPasteRaw('');
  };

  const previewBlock = mode === 'table' ? buildTableMarkdown().trim() : buildChartMarkdown().trim();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'table' ? 'Insert Data Table' : 'Insert Chart'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(15, 20, 30, 0.72)',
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
          maxWidth: 920,
          maxHeight: '90vh',
          overflowY: 'auto',
          border: '2px solid #111',
          padding: 22,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            {mode === 'table'
              ? isEn
                ? 'Spreadsheet / Data Table Builder'
                : 'Tagagawa ng Talahanayan'
              : isEn
                ? 'Chart / Graph Builder'
                : 'Tagagawa ng Tsart / Grap'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            style={{ border: '1px solid #CCC', background: '#fff', padding: '4px 10px', cursor: 'pointer', fontSize: 12 }}
          >
            {isEn ? 'Close' : 'Isara'}
          </button>
        </div>

        {mode === 'table' ? (
          <>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => {
                  setHeaders((h) => [...h, `Col ${h.length + 1}`]);
                  setRows((r) => r.map((row) => [...row, '']));
                }}
                style={{ border: '1px solid #111', background: '#fff', padding: '5px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
              >
                + {isEn ? 'Column' : 'Kolum'}
              </button>
              <button
                type="button"
                onClick={() => setRows((r) => [...r, headers.map(() => '')])}
                style={{ border: '1px solid #111', background: '#fff', padding: '5px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
              >
                + {isEn ? 'Row' : 'Hilera'}
              </button>
              {headers.length > 2 && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaders((h) => h.slice(0, -1));
                    setRows((r) => r.map((row) => row.slice(0, -1)));
                  }}
                  style={{ border: '1px solid #CCC', background: '#fff', padding: '5px 10px', fontSize: 12, cursor: 'pointer' }}
                >
                  − {isEn ? 'Column' : 'Kolum'}
                </button>
              )}
            </div>

            <div style={{ overflowX: 'auto', border: '1px solid #D4D4D4' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#F4F6FA' }}>
                    {headers.map((h, cIdx) => (
                      <th key={cIdx} style={{ border: '1px solid #E5E5E5', padding: 4 }}>
                        <input
                          value={h}
                          aria-label={`Header column ${cIdx + 1}`}
                          onChange={(e) =>
                            setHeaders((prev) => prev.map((v, i) => (i === cIdx ? e.target.value : v)))
                          }
                          style={{ width: '100%', border: 'none', background: 'transparent', fontWeight: 700, fontSize: 13, padding: 6, boxSizing: 'border-box' }}
                        />
                      </th>
                    ))}
                    <th style={{ width: 38, border: '1px solid #E5E5E5' }} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {headers.map((_, cIdx) => (
                        <td key={cIdx} style={{ border: '1px solid #E5E5E5', padding: 4 }}>
                          <input
                            value={row[cIdx] ?? ''}
                            aria-label={`Row ${rIdx + 1} column ${cIdx + 1}`}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r, ri) =>
                                  ri === rIdx ? r.map((c, ci) => (ci === cIdx ? e.target.value : c)) : r
                                )
                              )
                            }
                            style={{ width: '100%', border: 'none', fontSize: 13, padding: 6, boxSizing: 'border-box' }}
                          />
                        </td>
                      ))}
                      <td style={{ border: '1px solid #E5E5E5', textAlign: 'center' }}>
                        {rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setRows((prev) => prev.filter((_, i) => i !== rIdx))}
                            title="Remove row"
                            style={{ border: 'none', background: 'transparent', color: '#991B1B', cursor: 'pointer', fontWeight: 700 }}
                          >
                            ×
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <textarea
                rows={2}
                value={pasteRaw}
                onChange={(e) => setPasteRaw(e.target.value)}
                placeholder={isEn ? 'Optional: paste rows directly from Excel / Google Sheets (TSV or CSV)…' : 'Opsyonal: mag-paste mula sa Excel / Google Sheets…'}
                style={{ flex: '1 1 300px', padding: 8, border: '1px solid #D4D4D4', fontSize: 12, fontFamily: 'inherit' }}
              />
              <button
                type="button"
                onClick={handleParsePaste}
                disabled={!pasteRaw.trim()}
                style={{ border: '1px solid #111', background: '#fff', padding: '8px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
              >
                {isEn ? 'Load Pasted Data' : 'I-load ang Data'}
              </button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 600 }}>
                {isEn ? 'Chart Type' : 'Uri ng Tsart'}
                <select
                  value={chartType}
                  onChange={(e) => setChartType(e.target.value as ChartType)}
                  style={{ display: 'block', width: '100%', minHeight: 36, marginTop: 4, padding: '0 8px' }}
                >
                  <option value="bar">{isEn ? 'Bar Chart' : 'Bar Chart'}</option>
                  <option value="line">{isEn ? 'Line Chart' : 'Line Chart'}</option>
                  <option value="pie">{isEn ? 'Pie / Donut Chart' : 'Pie / Donut Chart'}</option>
                </select>
              </label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>
                {isEn ? 'Chart Title' : 'Pamagat'}
                <input
                  value={chartTitle}
                  onChange={(e) => setChartTitle(e.target.value)}
                  style={{ display: 'block', width: '100%', minHeight: 36, marginTop: 4, padding: '0 10px', boxSizing: 'border-box' }}
                />
              </label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>
                {isEn ? 'Unit (optional)' : 'Yunit (opsyonal)'}
                <input
                  value={chartUnit}
                  onChange={(e) => setChartUnit(e.target.value)}
                  placeholder="₱B, %, projects"
                  style={{ display: 'block', width: '100%', minHeight: 36, marginTop: 4, padding: '0 10px', boxSizing: 'border-box' }}
                />
              </label>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {chartItems.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    value={item.label}
                    placeholder="Label"
                    onChange={(e) =>
                      setChartItems((prev) =>
                        prev.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it))
                      )
                    }
                    style={{ flex: '2 1 180px', minHeight: 34, padding: '0 8px', border: '1px solid #D4D4D4' }}
                  />
                  <input
                    type="number"
                    step="any"
                    value={item.value}
                    placeholder="Value"
                    onChange={(e) =>
                      setChartItems((prev) =>
                        prev.map((it, i) => (i === idx ? { ...it, value: e.target.value } : it))
                      )
                    }
                    style={{ flex: '1 1 100px', minHeight: 34, padding: '0 8px', border: '1px solid #D4D4D4' }}
                  />
                  {chartItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setChartItems((prev) => prev.filter((_, i) => i !== idx))}
                      style={{ border: '1px solid #D4D4D4', background: '#fff', color: '#991B1B', padding: '4px 10px', cursor: 'pointer' }}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              <div>
                <button
                  type="button"
                  onClick={() => setChartItems((prev) => [...prev, { label: '', value: '' }])}
                  style={{ border: '1px solid #111', background: '#fff', padding: '5px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                >
                  + {isEn ? 'Add Data Point' : 'Magdagdag ng Datos'}
                </button>
              </div>
            </div>
          </>
        )}

        <div style={{ borderTop: '1px solid #E5E5E5', paddingTop: 12 }}>
          <p style={{ margin: '0 0 8px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#666' }}>
            {isEn ? 'Live Preview' : 'Live Preview'}
          </p>
          <RichBody blocks={[previewBlock]} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            type="button"
            onClick={onClose}
            style={{ border: '1px solid #CCC', background: '#fff', padding: '0 16px', minHeight: 38, cursor: 'pointer', fontSize: 13 }}
          >
            {isEn ? 'Cancel' : 'Kanselahin'}
          </button>
          <button
            type="button"
            onClick={() => {
              onInsert(mode === 'table' ? buildTableMarkdown() : buildChartMarkdown());
              onClose();
            }}
            style={{
              border: 0,
              background: ACCENT,
              color: '#fff',
              padding: '0 18px',
              minHeight: 38,
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            {mode === 'table'
              ? isEn
                ? 'Insert Table'
                : 'Ilagay ang Talahanayan'
              : isEn
                ? 'Insert Chart'
                : 'Ilagay ang Tsart'}
          </button>
        </div>
      </div>
    </div>
  );
}
