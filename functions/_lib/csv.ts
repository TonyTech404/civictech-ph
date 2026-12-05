/** Quote every cell and make spreadsheet formula prefixes inert, including legacy data. */
export function csvCell(value: string): string {
  const text = String(value).replace(/[\u0000-\u001f\u007f]/g, ' ');
  const safe = /^[\s]*[=+@\-＝＋＠－]/u.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
