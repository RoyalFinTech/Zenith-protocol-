const htmlEscapes: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
};
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => htmlEscapes[character] ?? character);

export function renderReferralPreviewHtml(rawCode: string, appOrigin: string): string | null {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,32}$/.test(code)) return null;

  const origin = new URL(appOrigin).origin;
  // The continue flag lets the SPA receive the original referral query without
  // the legacy-link preview handler rendering the invitation page again.
  const referralUrl = new URL(`/?ref=${encodeURIComponent(code)}&continue=1`, origin).toString();
  const shareUrl = new URL(`/r/${encodeURIComponent(code)}`, origin).toString();
  const logoUrl = new URL('/zenit-logo.png?v=zenit-official-20261204', origin).toString();
  const title = 'Join ZENIT Protocol';
  const description = 'Explore the ZENIT Protocol ecosystem: wallet-connected access, member programs, referral tools and on-chain activity. Discover the platform and decide whether it is right for you.';
  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);
  const safeCode = escapeHtml(code);
  const safeReferralUrl = escapeHtml(referralUrl);
  const safeShareUrl = escapeHtml(shareUrl);
  const safeLogoUrl = escapeHtml(logoUrl);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#07111f">
<title>${safeTitle} · ZENIT Protocol</title>
<meta name="description" content="${safeDescription}">
<link rel="canonical" href="${safeShareUrl}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ZENIT Protocol">
<meta property="og:title" content="${safeTitle}">
<meta property="og:description" content="${safeDescription}">
<meta property="og:url" content="${safeShareUrl}">
<meta property="og:image" content="${safeLogoUrl}">
<meta property="og:image:alt" content="Official ZENIT Protocol logo">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${safeTitle}">
<meta name="twitter:description" content="${safeDescription}">
<meta name="twitter:image" content="${safeLogoUrl}">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at 50% 0,rgba(202,166,82,.16),transparent 38%),#07111f;color:#f2f7fd;font:16px/1.6 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}.invite{width:min(100%,620px);padding:clamp(24px,6vw,48px);border:1px solid rgba(240,207,114,.28);border-radius:24px;background:linear-gradient(145deg,#102039,#0b1829 68%,#111a28);box-shadow:0 24px 80px #0008;text-align:center}.logo{width:min(190px,52vw);height:auto;max-height:190px;object-fit:contain;margin:0 auto 18px}.eyebrow{color:#f0cf72;font-size:12px;font-weight:800;letter-spacing:.2em;text-transform:uppercase}.invite h1{margin:10px 0;font-size:clamp(28px,6vw,42px);line-height:1.12}.invite p{max-width:480px;margin:0 auto 22px;color:#b6c7d9}.code{display:inline-block;margin:0 0 24px;padding:8px 14px;border:1px solid rgba(240,207,114,.3);border-radius:999px;color:#f0cf72;font-weight:800;letter-spacing:.12em}.cta{display:inline-flex;min-height:50px;align-items:center;justify-content:center;padding:0 24px;border-radius:12px;background:linear-gradient(180deg,#f0cf72,#caa652);color:#17130a;font-weight:850;text-decoration:none}.foot{margin-top:22px!important;font-size:12px;color:#8197ae!important}
</style>
</head>
<body><main class="invite">
<img class="logo" src="/zenit-logo.png?v=zenit-official-20261204" alt="Official ZENIT Protocol logo">
<div class="eyebrow">You’ve been invited</div>
<h1>Discover ZENIT Protocol</h1>
<p>Explore a connected digital ecosystem with wallet-based access, member programs, referral tools and on-chain activity. Learn how the platform works, review its details and decide whether you would like to join.</p>
<div class="code">INVITATION CODE · ${safeCode}</div><br>
<a class="cta" href="${safeReferralUrl}">Explore ZENIT Protocol</a>
<p class="foot">Official ZENIT Protocol website · Your invitation code will be carried into registration.</p>
</main></body></html>`;
}
