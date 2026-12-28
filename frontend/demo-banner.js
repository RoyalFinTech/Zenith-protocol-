(() => {
  const mount = () => {
    if (document.getElementById('zenitDemoEnvironmentBanner')) return;
    const style = document.createElement('style');
    style.textContent = `
      #zenitDemoEnvironmentBanner{position:fixed;inset:0 0 auto;z-index:10000;min-height:28px;display:flex;align-items:center;justify-content:center;gap:8px;padding:5px 12px;background:#201d15;color:#f0d991;border-bottom:1px solid #705d31;font:800 10px/1.3 Inter,system-ui,sans-serif;letter-spacing:.09em;text-align:center;text-transform:uppercase}
      #zenitDemoEnvironmentBanner .zenit-demo-dot{width:7px;height:7px;flex:0 0 7px;border-radius:50%;background:#e3bd5f;box-shadow:0 0 0 4px rgba(227,189,95,.12)}
      body:has(#appShell) .public-menu-toggle,body:has(#appShell) .public-notification-bell{top:max(36px,calc(env(safe-area-inset-top) + 36px))}
      body:has(#appShell) .public-menu-panel{top:90px}
      body:not(:has(#appShell)){padding-top:30px}
      @media(max-width:560px){#zenitDemoEnvironmentBanner{font-size:8px;letter-spacing:.045em;padding-left:5px;padding-right:5px}}
    `;
    const banner = document.createElement('div');
    banner.id = 'zenitDemoEnvironmentBanner';
    banner.setAttribute('role','status');
    banner.setAttribute('aria-label','Demo environment notice');
    banner.innerHTML = '<span class="zenit-demo-dot" aria-hidden="true"></span><span>DEMO ENVIRONMENT — SIMULATED DATA — NO REAL FUNDS</span>';
    document.head.appendChild(style);
    document.body.prepend(banner);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();