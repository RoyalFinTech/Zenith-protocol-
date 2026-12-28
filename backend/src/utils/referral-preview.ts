const htmlEscapes: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
};
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => htmlEscapes[character] ?? character);

export function renderReferralPreviewHtml(rawCode: string, appOrigin: string): string | null {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-F0-9]{12}$/.test(code)) return null;

  const origin = new URL(appOrigin).origin;
  // Continue opens the wallet-first welcome screen while preserving the referral code.
  const referralUrl = new URL(`/?ref=${encodeURIComponent(code)}&continue=1`, origin).toString();
  const shareUrl = new URL(`/r/${encodeURIComponent(code)}`, origin).toString();
  const logoUrl = new URL('/zenit-logo.png?v=zenit-official-20261204', origin).toString();
  const bannerUrl = new URL('/zenith%20banna.jpeg?v=zenit-channel-banner-20261228', origin).toString();
  const title = 'ZENIT Protocol | Decentralized Web3 Wealth Ecosystem';
  const description = 'Discover ZENIT Protocol, a connected digital wealth ecosystem built on BNB Smart Chain, bringing together wallet connectivity, blockchain-powered transactions, member programs, referral tools and on-chain participation.';
  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);
  const safeCode = escapeHtml(code);
  const safeReferralUrl = escapeHtml(referralUrl);
  const safeShareUrl = escapeHtml(shareUrl);
  const safeLogoUrl = escapeHtml(logoUrl);
  const safeBannerUrl = escapeHtml(bannerUrl);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#07111f">
<title>${safeTitle}</title>
<meta name="description" content="${safeDescription}">
<link rel="canonical" href="${safeShareUrl}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ZENIT Protocol">
<meta property="og:title" content="${safeTitle}">
<meta property="og:description" content="${safeDescription}">
<meta property="og:url" content="${safeShareUrl}">
<meta property="og:image" content="${safeBannerUrl}">\n<meta property="og:image:secure_url" content="${safeBannerUrl}">\n<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:alt" content="Official ZENIT Protocol invitation banner">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${safeTitle}">
<meta name="twitter:description" content="${safeDescription}">
<meta name="twitter:image" content="${safeBannerUrl}">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100svh;display:grid;place-items:center;padding:clamp(14px,3vw,32px);background:radial-gradient(ellipse at 50% 0,rgba(202,166,82,.18),transparent 42%),#07111f;color:#f2f7fd;font:16px/1.65 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
.invite{position:relative;width:min(100%,760px);padding:clamp(26px,5vw,58px);overflow:hidden;border:1px solid rgba(240,207,114,.3);border-radius:26px;background:linear-gradient(145deg,#102039,#0b1829 66%,#111a28);box-shadow:0 28px 90px #0009;text-align:center}
.invite:before{content:"";position:absolute;inset:0 12% auto;height:1px;background:linear-gradient(90deg,transparent,rgba(240,207,114,.65),transparent)}
.logo{display:block;width:min(150px,40vw);height:auto;max-height:130px;object-fit:contain;margin:0 auto 18px}.share-banner{display:block;width:100%;max-height:360px;aspect-ratio:1200/630;object-fit:cover;border:1px solid rgba(240,207,114,.22);border-radius:16px;margin:0 auto 24px;background:#0b1829}
.eyebrow{color:#f0cf72;font-size:11px;font-weight:850;letter-spacing:.22em;text-transform:uppercase}
h1{margin:12px auto 16px;max-width:640px;font-size:clamp(30px,6vw,52px);line-height:1.08;letter-spacing:-.04em}
.lead{max-width:610px;margin:0 auto 24px;color:#c2d0df;font-size:clamp(15px,2vw,18px);line-height:1.75}
.pill-row{display:flex;flex-wrap:wrap;justify-content:center;gap:9px;margin:0 auto 26px}
.pill{padding:7px 12px;border:1px solid rgba(240,207,114,.22);border-radius:999px;background:rgba(240,207,114,.06);color:#e8d7a0;font-size:12px;font-weight:750}
.code{display:inline-flex;flex-wrap:wrap;justify-content:center;gap:7px;margin:0 0 24px;padding:10px 16px;border:1px solid rgba(240,207,114,.34);border-radius:999px;color:#f0cf72;font-size:clamp(12px,2vw,15px);font-weight:850;letter-spacing:.1em}
.cta{display:inline-flex;min-height:54px;max-width:100%;align-items:center;justify-content:center;padding:0 28px;border:1px solid rgba(255,244,199,.24);border-radius:13px;background:linear-gradient(180deg,#f4d77f,#caa652);color:#17130a;font-weight:900;text-decoration:none;box-shadow:0 10px 28px rgba(202,166,82,.2);transition:transform .18s ease,filter .18s ease}
.cta:hover{transform:translateY(-2px);filter:brightness(1.06)}
.cta:focus-visible{outline:3px solid #fff1b3;outline-offset:4px}
.foot{margin:22px 0 0;color:#91a8c1;font-size:12px}
@media(max-width:520px){.invite{border-radius:18px}.logo{width:min(160px,46vw)}.pill-row{gap:7px}.pill{font-size:11px}.code{border-radius:14px;letter-spacing:.06em}.cta{width:100%;padding:0 16px}}
@media(prefers-reduced-motion:reduce){.cta{transition:none}.cta:hover{transform:none}}
</style>
</head>
<body><main class="invite">
<img class="logo" src="/zenit-logo.png?v=zenit-official-20261204" alt="Official ZENIT Protocol logo">\n<img class="share-banner" src="${safeBannerUrl}" alt="ZENIT Protocol official invitation banner">\n<img class="share-banner" src="${safeBannerUrl}" alt="ZENIT Protocol official invitation banner">
<img class="share-banner" src="${safeBannerUrl}" alt="ZENIT Protocol official invitation banner">\n<div class="eyebrow">Your invitation to the ZENIT ecosystem</div>
<h1>Welcome to ZENIT Protocol</h1>
<p class="lead">Step into a connected decentralized digital wealth ecosystem built on <strong>BNB Smart Chain</strong>. ZENIT brings wallet connectivity, blockchain-powered transactions, structured member programs, referral tools and on-chain participation together in one modern Web3 experience.</p>
<div class="pill-row" aria-label="ZENIT ecosystem features"><span class="pill">BNB Smart Chain</span><span class="pill">Wallet-connected access</span><span class="pill">On-chain activity</span><span class="pill">Member network</span></div>
<div class="code"><span>YOUR INVITATION CODE</span><span>·</span><span>${safeCode}</span></div><br>
<a class="cta" href="${safeReferralUrl}">Continue to connect wallet&nbsp; →</a>
<p class="foot">Continue to the official ZENIT Protocol welcome page. Your invitation will be linked to your wallet when you connect.</p>
</main></body></html>`;
}
