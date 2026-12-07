export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}

interface Story { slug: string; kicker: { en: string }; title: { en: string }; deck: { en: string } }
export function renderNewsletterIssue(siteUrl: string, subject: string, intro: string, picked: Story[]) {
  const origin = new URL(siteUrl).origin;
    const itemsHtml = picked
      .map(
        (s) =>
          `<tr><td style="padding:16px 0;border-bottom:1px solid #E5E5E5;">
            <p style="margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#0A44BD;">${escapeHtml(s.kicker.en)}</p>
            <h3 style="margin:0 0 6px;font-family:Inter,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:20px;line-height:1.25;color:#111;"><a href="${origin}/article/${encodeURIComponent(s.slug)}" style="color:#111;text-decoration:none;">${escapeHtml(s.title.en)}</a></h3>
            <p style="margin:0;font-size:14px;line-height:1.5;color:#444;">${escapeHtml(s.deck.en)}</p>
          </td></tr>`
      )
      .join('');
    const html = `<div style="background:#F7F8FA;padding:32px 16px;font-family:Inter,system-ui,sans-serif;color:#111;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #E5E5E5;border-top:4px solid #0A44BD;">
        <tr><td style="padding:24px 32px;border-bottom:1px solid #E5E5E5;">
          <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#0A44BD;">CivicTech Journal Weekly</p>
          <h1 style="margin:0;font-family:Inter,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:26px;font-weight:600;color:#111;">${escapeHtml(subject)}</h1>
        </td></tr>
        <tr><td style="padding:20px 32px 8px;font-size:15px;line-height:1.6;color:#222;">
          <p style="margin:0;">${escapeHtml(intro)}</p>
        </td></tr>
        <tr><td style="padding:0 32px 24px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemsHtml}</table>
        </td></tr>
        <tr><td style="padding:16px 32px;background:#F7F8FA;border-top:1px solid #E5E5E5;font-size:12px;color:#666;">
          CivicTech Journal by BetterGov.ph · <a href="${origin}/profile" style="color:#0A44BD;">Manage subscription</a>
        </td></tr>
      </table>
    </div>`;
    const text = `${subject}\n\n${intro}\n\n${picked
      .map((s) => `- ${s.title.en}: ${origin}/article/${encodeURIComponent(s.slug)}`)
      .join('\n')}`;
    return { subject, html, text };
}
