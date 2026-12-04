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
  const title = 'Welcome to ZENIT Protocol';
  const description = 'Discover ZENIT Protocol, a decentralized Web3 ecosystem powered by BNB Smart Chain. Connect your wallet, explore structured member programs, follow your network and review blockchain-verified transactions in one connected experience.';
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
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at 50% 0,rgba(202,166,82,.16),transparent 38%),#07111f;color:#f2f7fd;font:16px/1.6 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}.invite{width:min(100%,620px);padding:clamp(24px,6vw,48px);border:1px solid rgba(240,207,114,.28);border-radius:24px;background:linear-gradient(145deg,#102039,#0b1829 68%,#111a28);box-shadow:0 24px 80px #0008;text-align:center}.logo{width:min(190px,52vw);height:auto;max-height:190px;object-fit:contain;margin:0 auto 18px}.eyebrow{color:#f0cf72;font-size:12px;font-weight:800;letter-spacing:.2em;text-transform:uppercase}.invite h1{margin:10px 0 14px;font-size:clamp(30px,6vw,46px);line-height:1.08;letter-spacing:-.035em}.invite .lead{max-width:510px;margin:0 auto 22px;color:#c5d4e5;font-size:clamp(15px,2.2vw,17px);line-height:1.75}.invite .network-line{display:inline-flex;align-items:center;gap:8px;margin:0 auto 18px;padding:7px 12px;border:1px solid rgba(240,207,114,.24);border-radius:999px;color:#f0cf72;font-size:11px;font-weight:850;letter-spacing:.12em}.invite .network-line:before{content:"";width:7px;height:7px;border-radius:50%;background:#f0cf72;box-shadow:0 0 0 4px rgba(240,207,114,.12)}.features{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin:24px 0}.features span{display:flex;align-items:center;justify-content:center;min-height:54px;padding:10px;border:1px solid rgba(151,180,211,.16);border-radius:12px;background:rgba(255,255,255,.025);color:#d9e5f2;font-size:12px;font-weight:700;line-height:1.4}.code{display:inline-block;max-width:100%;margin:0 0 22px;padding:10px 16px;border:1px solid rgba(240,207,114,.3);border-radius:999px;color:#f0cf72;font-size:clamp(11px,2.2vw,14px);font-weight:850;letter-spacing:.1em;overflow-wrap:anywhere}.cta{display:inline-flex;width:min(100%,360px);min-height:54px;align-items:center;justify-content:center;padding:0 24px;border-radius:13px;background:linear-gradient(180deg,#f5dc8f,#caa652);color:#17130a;font-weight:900;text-decoration:none;box-shadow:0 12px 30px rgba(202,166,82,.2);transition:transform .18s ease,box-shadow .18s ease}.cta:hover{transform:translateY(-2px);box-shadow:0 16px 34px rgba(202,166,82,.28)}.foot{margin-top:20px!important;font-size:12px;color:#8197ae!important}@media(max-width:520px){body{padding:14px}.invite{padding:28px 20px;border-radius:20px}.logo{width:min(165px,55vw);margin-bottom:14px}.features{grid-template-columns:1fr;gap:7px;margin:18px 0}.features span{min-height:42px}.code{border-radius:14px;line-height:1.5}}
</style>
</head>
<body><main class="invite">
<img class="logo" src="/zenit-logo.png?v=zenit-official-20261204" alt="Official ZENIT Protocol logo">
<div class="eyebrow">You’re invited to the network</div>
<h1>Welcome to ZENIT Protocol</h1>
<div class="network-line">DECENTRALIZED WEB3 · BNB SMART CHAIN</div>
<p class="lead">Discover a decentralized Web3 ecosystem powered by BNB Smart Chain. ZENIT brings wallet-connected access, structured member programs, referral connections and blockchain-verified transactions together in one connected digital experience.</p>
<div class="features"><span>BNB Smart Chain foundation</span><span>Wallet-connected experience</span><span>Transparent on-chain activity</span></div>
<div class="code">YOUR INVITATION CODE · ${safeCode}</div><br>
<a class="cta" href="${safeReferralUrl}">CONTINUE TO ZENIT PROTOCOL&nbsp; →</a>
<p class="foot">Your invitation code will be carried into the official onboarding process.</p>
</main></body></html>`;
}
