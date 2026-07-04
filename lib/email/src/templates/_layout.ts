// Vorta-branded HTML layout. Inline styles only (email clients strip <style>).
const BG = "#0A0A0B";
const FG = "#FAFAFA";
const MUTED = "#A0A0A8";
const ACCENT = "#00D9FF";
const BORDER = "#1F1F23";
const CARD = "#121215";

export function layout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:${BG};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:${FG};">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${BG};">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;">
        <tr><td style="padding-bottom:24px;">
          <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em;color:${FG};">
            <span style="color:${ACCENT};">●</span> Vorta
          </div>
        </td></tr>
        <tr><td style="background:${CARD};border:1px solid ${BORDER};border-radius:12px;padding:32px;">
          ${bodyHtml}
        </td></tr>
        <tr><td style="padding-top:24px;font-size:12px;color:${MUTED};text-align:center;line-height:1.6;">
          Vorta — a blockchain-native bank.<br>
          This is a transactional message. Do not reply.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function row(label: string, value: string): string {
  return `<tr>
    <td style="padding:8px 0;color:${MUTED};font-size:13px;width:40%;">${label}</td>
    <td style="padding:8px 0;color:${FG};font-size:14px;font-family:ui-monospace,Menlo,monospace;word-break:break-all;">${value}</td>
  </tr>`;
}

export function detailsTable(rows: string[]): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:16px 0;border-top:1px solid ${BORDER};border-bottom:1px solid ${BORDER};">${rows.join("")}</table>`;
}

export function cta(url: string, text: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;"><tr><td style="background:${ACCENT};border-radius:8px;">
    <a href="${url}" style="display:inline-block;padding:12px 20px;font-size:14px;font-weight:600;color:${BG};text-decoration:none;">${text} →</a>
  </td></tr></table>`;
}

export function heading(text: string): string {
  return `<div style="font-size:18px;font-weight:600;margin:0 0 12px;color:${FG};">${text}</div>`;
}

export function paragraph(text: string): string {
  return `<p style="font-size:14px;line-height:1.6;color:${FG};margin:0 0 12px;">${text}</p>`;
}

export function escape(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c] as string));
}
