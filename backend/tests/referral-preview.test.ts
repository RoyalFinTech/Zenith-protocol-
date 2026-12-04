import { describe, expect, it } from 'vitest';
import { renderReferralPreviewHtml } from '../src/utils/referral-preview.js';

describe('branded referral share preview', () => {
  it('renders crawler-readable metadata with the official logo and a referral CTA', () => {
    const html = renderReferralPreviewHtml('ABCD2345', 'https://zenith-protocol-qvfe.onrender.com');
    expect(html).not.toBeNull();
    expect(html).toContain('<meta property="og:title" content="Welcome to ZENIT Protocol">');
    expect(html).toContain('<meta property="og:description"');
    expect(html).toContain('https://zenith-protocol-qvfe.onrender.com/zenit-logo.png');
    expect(html).toContain('https://zenith-protocol-qvfe.onrender.com/?ref=ABCD2345&amp;continue=1');
    expect(html).toContain('INVITATION CODE · ABCD2345');
    expect(html).toContain('DECENTRALIZED WEB3 · BNB SMART CHAIN');
    expect(html).toContain('blockchain-verified transactions');
    expect(html).toContain('CONTINUE TO ZENIT PROTOCOL');
    expect(html).not.toContain('decide whether you would like to join');
  });

  it('rejects malformed referral codes rather than reflecting unsafe input', () => {
    expect(renderReferralPreviewHtml('<script>alert(1)</script>', 'https://zenith-protocol-qvfe.onrender.com')).toBeNull();
    expect(renderReferralPreviewHtml('ABC', 'https://zenith-protocol-qvfe.onrender.com')).toBeNull();
  });

  it('uses only the configured application origin for share metadata', () => {
    const html = renderReferralPreviewHtml('ZXCV6789', 'https://zenith-protocol-qvfe.onrender.com/some/path');
    expect(html).toContain('https://zenith-protocol-qvfe.onrender.com/r/ZXCV6789');
    expect(html).not.toContain('/some/path/r/ZXCV6789');
  });
});

describe('legacy referral continuation', () => {
  it('returns to the member app with the referral code while bypassing the legacy preview handler', () => {
    const html = renderReferralPreviewHtml('OLDREF88', 'https://zenith-protocol-qvfe.onrender.com');
    expect(html).toContain('href="https://zenith-protocol-qvfe.onrender.com/?ref=OLDREF88&amp;continue=1"');
  });
});
