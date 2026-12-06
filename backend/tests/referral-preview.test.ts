import { describe, expect, it } from 'vitest';
import { renderReferralPreviewHtml } from '../src/utils/referral-preview.js';

describe('branded referral share preview', () => {
  it('renders the official logo, BNB Smart Chain positioning and a clear wallet-first welcome CTA', () => {
    const html = renderReferralPreviewHtml('ABCD2345', 'https://zenith-protocol-qvfe.onrender.com');
    expect(html).not.toBeNull();
    expect(html).toContain('<meta property="og:title" content="ZENIT Protocol | Decentralized Web3 Wealth Ecosystem">');
    expect(html).toContain('<meta property="og:description"');
    expect(html).toContain('https://zenith-protocol-qvfe.onrender.com/zenit-logo.png');
    expect(html).toContain('https://zenith-protocol-qvfe.onrender.com/?ref=ABCD2345&amp;continue=1');
    expect(html).toContain('YOUR INVITATION CODE');
    expect(html).toContain('ABCD2345');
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
    const html = renderReferralPreviewHtml('ZXCV6789', 'https://zenith-protocol-qvfe.onrender.com/some/path');
    expect(html).toContain('https://zenith-protocol-qvfe.onrender.com/r/ZXCV6789');
    expect(html).not.toContain('/some/path/r/ZXCV6789');
  });
});

describe('wallet-first referral continuation', () => {
  it('returns to the wallet-first welcome screen with the referral code while bypassing the preview handler', () => {
    const html = renderReferralPreviewHtml('OLDREF88', 'https://zenith-protocol-qvfe.onrender.com');
    expect(html).toContain('href="https://zenith-protocol-qvfe.onrender.com/?ref=OLDREF88&amp;continue=1"');
  });
});
