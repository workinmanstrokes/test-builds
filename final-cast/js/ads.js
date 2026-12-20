// Opt-in rewarded ads for Final Cast. Rewarded only, never interstitials or banners.
// Android app: AdMob via @capacitor-community/admob with Google UMP consent.
// CrazyGames build: rewarded video through FC_PORTAL (portal.js).
// Anywhere else every call is a no-op and no ad buttons are shown.
// For browser testing on localhost / 127.0.0.1, add ?adsim=1 to the URL to get a 2-second "TEST AD" overlay instead of a real ad.
// Adapted from Brainrot: Tactical Aura Rush's js/ads.js.
(function (root) {
  'use strict';
  // ----- Pure logic -----
  const dayKey = (now = Date.now()) => { const d = new Date(now); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  // ledger lives in the save (S.ads): { day, count } = rewarded ads watched today, all placements together.
  function gate(led, placement, cfg, now = Date.now()) {
    const day = dayKey(now);
    if (led.day !== day) { led.day = day; led.count = 0; }
    if (led.count >= (cfg.dailyCap || 20)) return { ok: false, why: 'Daily ad limit reached' };
    return { ok: true };
  }
  function record(led) { led.count = (led.count || 0) + 1; }
  const core = { dayKey, gate, record };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }

  // ----- Runtime (browser / Capacitor) -----
  const CFG = (root.FC_CONFIG && root.FC_CONFIG.ADS) || { enabled: false };
  const cap = root.Capacitor;
  const android = !!(cap && cap.isNativePlatform && cap.isNativePlatform() && cap.getPlatform && cap.getPlatform() === 'android');
  const AdMob = android && cap.Plugins ? cap.Plugins.AdMob : null;
  // Local dev servers only, never the CrazyGames build: on a live URL anyone could add ?adsim=1 and take rewards without an ad.
  const loc = root.location || {};
  const devHost = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(loc.hostname || '');
  const simulate = !android && devHost && root.PORTAL_BUILD !== 'crazygames' && /[?&]adsim=1\b/.test(loc.search || '');
  let ready = false, canRequest = false, privacyRequired = false, loaded = false, busy = false, closedAt = 0;
  // The game mutes its audio while an ad is up (CrazyGames requires it; fine for AdMob too).
  const signal = n => { try { root.dispatchEvent(new Event(n)); } catch (e) { /* old WebView */ } };

  let initP = null;
  function init() { return initP || (initP = doInit()); }
  async function doInit() {
    if (root.FC_PORTAL && root.FC_PORTAL.active) { try { await root.FC_PORTAL.init(); } catch (e) { /* portal unavailable: no offers */ } }
    if (!CFG.enabled || !AdMob) return;
    try {
      let info = await AdMob.requestConsentInfo();
      if (info.isConsentFormAvailable && info.status === 'REQUIRED') info = await AdMob.showConsentForm();
      applyConsent(info);
    } catch (e) { console.warn('consent', e); canRequest = false; }
    try {
      await AdMob.initialize({ initializeForTesting: CFG.testing, maxAdContentRating: CFG.maxAdContentRating || 'Teen' });
      ready = true; preload();
    } catch (e) { console.warn('ads init failed', e); }
  }
  function applyConsent(info) {
    canRequest = !!info && info.canRequestAds !== false;
    privacyRequired = !!info && info.privacyOptionsRequirementStatus === 'REQUIRED';
  }
  async function showPrivacyOptions() {
    if (!AdMob) return;
    try { await AdMob.showPrivacyOptionsForm(); applyConsent(await AdMob.requestConsentInfo()); preload(); } catch (e) { console.warn('privacy options', e); }
  }
  async function preload() {
    if (!ready || !canRequest || loaded) return;
    try { await AdMob.prepareRewardVideoAd({ adId: CFG.rewardedId, isTesting: CFG.testing }); loaded = true; } catch (e) { loaded = false; }
  }
  const portal = () => !!(root.FC_PORTAL && root.FC_PORTAL.active && root.FC_PORTAL.available());
  const available = () => !!CFG.enabled && !busy && (simulate || portal() || (ready && canRequest));
  /** Can this placement be offered right now? (ads available + daily cap) */
  function canOffer(led, placement) { return available() && gate(led, placement, CFG).ok; }
  /** Resolves true only if the reward was earned. Never forced: only called from a button the player tapped. */
  async function show(led, placement) {
    if (!canOffer(led, placement)) return false;
    busy = true; let earned = false; signal('fcads:open');
    try { earned = simulate ? await simulated() : portal() ? await root.FC_PORTAL.rewarded() : await nativeRewarded(); } catch (e) { earned = false; } finally { busy = false; closedAt = Date.now(); signal('fcads:close'); }
    if (earned) record(led, placement);
    return earned;
  }
  function nativeRewarded() {
    return new Promise(async res => {
      let earned = false, done = false; const hs = [];
      const finish = v => { if (done) return; done = true; hs.forEach(h => h && h.remove && h.remove()); loaded = false; setTimeout(preload, 1500); res(v); };
      try {
        hs.push(await AdMob.addListener('onRewardedVideoAdReward', () => { earned = true; }));
        hs.push(await AdMob.addListener('onRewardedVideoAdDismissed', () => finish(earned)));
        hs.push(await AdMob.addListener('onRewardedVideoAdFailedToShow', () => finish(false)));
        if (!loaded) await AdMob.prepareRewardVideoAd({ adId: CFG.rewardedId, isTesting: CFG.testing });
        const item = await AdMob.showRewardVideoAd(); if (item) earned = true;
        setTimeout(() => finish(earned), 90000);
      } catch (e) { finish(false); }
    });
  }
  function simulated() {
    return new Promise(res => {
      const el = document.createElement('div'); el.id = 'fakeAd';
      el.style.cssText = 'position:fixed;inset:0;z-index:999;background:#000d;color:#fff;display:flex;align-items:center;justify-content:center;font:bold 22px sans-serif;text-align:center';
      el.innerHTML = '<div>TEST AD<br><small style="font-size:13px">Real rewarded ads only play in the Android app</small><br><span>2</span></div>';
      document.body.appendChild(el); let n = 2;
      const t = setInterval(() => { n--; el.querySelector('span').textContent = n; if (n <= 0) { clearInterval(t); el.remove(); res(true); } }, 1000);
    });
  }
  root.FCAds = Object.assign({}, core, { init,
    /** True if an ad was on screen at any moment since time t (ms). The Android ad covers the WebView, so frames stop. */
    coveredSince: t => busy || closedAt >= t, ready: () => initP || Promise.resolve(), available, canOffer, show, showPrivacyOptions,
    privacyRequired: () => privacyRequired, info: () => ({ android, simulate, ready, canRequest, privacyRequired, testing: !!CFG.testing }) });
})(typeof window !== 'undefined' ? window : globalThis);
