import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderReferralPreviewHtml } from '../src/utils/referral-preview.js';

const serverSource = readFileSync(fileURLToPath(new URL('../src/server.ts', import.meta.url)), 'utf8');

describe('branded referral share preview', () => {
  it('renders the official logo, BNB Smart Chain positioning and a clear wallet-first welcome CTA', () => {
    const html = renderReferralPreviewHtml('ABCDEF123456', 'https://zenith-protocol-qvfe.onrender.com');
    expect(html).not.toBeNull();
    expect(html).toContain('<meta property="og:title" content="ZENIT Protocol | Decentralized Web3 Wealth Ecosystem">');
    expect(html).toContain('<meta property="og:description"');
    expect(html).toContain('<meta property="og:image" content="https://zenith-protocol-qvfe.onrender.com/zenith%20banna.jpeg?v=zenit-channel-banner-20261228">');
    expect(html).toContain('<meta property="og:image:secure_url"');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toContain('https://zenith-protocol-qvfe.onrender.com/zenith%20banna.jpeg?v=zenit-channel-banner-20261228');
    expect(html).toContain('ZENIT Protocol official invitation banner');
    expect(html).toContain('https://zenith-protocol-qvfe.onrender.com/?ref=ABCDEF123456&amp;continue=1');
    expect(html).toContain('YOUR INVITATION CODE');
    expect(html).toContain('ABCDEF123456');
    expect(html).toContain('built on <strong>BNB Smart Chain</strong>');
    expect(html).toContain('Continue to connect wallet');
    expect(html).toContain('Your invitation will be linked to your wallet when you connect.');
    expect(html).not.toContain('decide whether');
    expect(html).not.toContain('whether it is right for you');
  });

  it('rejects malformed referral codes rather than reflecting unsafe input', () => {
    expect(renderReferralPreviewHtml('<script>alert(1)</script>', 'https://zenith-protocol-qvfe.onrender.com')).toBeNull();
    expect(renderReferralPreviewHtml('ABC', 'https://zenith-protocol-qvfe.onrender.com')).toBeNull();
  });

  it('uses only the configured application origin for share metadata', () => {
    const html = renderReferralPreviewHtml('A1B2C3D4E5F6', 'https://zenith-protocol-qvfe.onrender.com/some/path');
    expect(html).toContain('https://zenith-protocol-qvfe.onrender.com/r/A1B2C3D4E5F6');
    expect(html).not.toContain('/some/path/r/A1B2C3D4E5F6');
  });
});

describe('referral crawler routing', () => {
  it('serves server-rendered Open Graph HTML to link-preview crawlers while preserving the normal splash-first redirect', () => {
    expect(serverSource).toContain('TelegramBot|Twitterbot|facebookexternalhit|WhatsApp');
    expect(serverSource).toContain('renderReferralPreviewHtml(code,env.appOrigin)');
    expect(serverSource).toContain("res.redirect(302,'/?ref='+encodeURIComponent(code)+'&continue=1')");
  });
});

describe('wallet-first referral continuation', () => {
  it('returns to the wallet-first welcome screen with the referral code while bypassing the preview handler', () => {
    const html = renderReferralPreviewHtml('A1B2C3D4E5F7', 'https://zenith-protocol-qvfe.onrender.com');
    expect(html).toContain('href="https://zenith-protocol-qvfe.onrender.com/?ref=A1B2C3D4E5F7&amp;continue=1"');
  });
});
