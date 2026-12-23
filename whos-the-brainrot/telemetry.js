/* DowntownDiddlerrr telemetry: crash reports (Sentry) + anonymous play stats (PostHog).
 * Kid-safe & private: no session replay, no autocapture, no input text, no user IDs/PII,
 * honors Do Not Track / Global Privacy Control, anonymous random ID only.
 * Off until Settings → Share anonymous gameplay stats (wtb.save.v1 settings.stats === true).
 * Loads lazily after the game is idle so it never slows startup or frame rate.
 * The DSN and phc_ key below are PUBLIC client keys (safe to ship), not secrets.
 * Same shared PostHog project as the other studio games; every event is labeled with GAME. */
(function (w, d) {
  var GAME = "Who's the Brainrot";
  var SENTRY_DSN = 'https://9ae0f030972004acf7998eb0d98fec6c@o4512310020407296.ingest.us.sentry.io/4512310039150592';
  var PH_KEY = 'phc_rBMVDM33tcz3GLrpiKqnRfAobinGsZyeSqwfrPgfKwom';
  var PH_HOST = 'https://us.i.posthog.com';
  var SENTRY_SRC = 'https://browser.sentry-cdn.com/11.9.0/bundle.min.js';
  var PH_SRC = 'https://us-assets.i.posthog.com/static/array.js';
  var n = w.navigator || {};
  var dnt = n.doNotTrack == '1' || w.doNotTrack == '1' || n.msDoNotTrack == '1' || n.globalPrivacyControl === true;
  // Local smoke tests stay on the device. https://localhost is the Android app and can report once the switch is on.
  var localHttp = location.protocol === 'http:' && /^(localhost|127\.)/.test(location.hostname);
  var queued = [];
  var started = false;
  var listening = false;
  var live = false;
  var early = [];
  var EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
  var clean = function (u) { return typeof u === 'string' ? u.split(/[?#]/)[0] : u; };
  var scrub = function (s) { return typeof s === 'string' ? s.replace(EMAIL, '[email]') : s; };

  function statsOn() {
    try {
      var raw = localStorage.getItem('wtb.save.v1');
      var saved = raw ? JSON.parse(raw) : null;
      return !!(saved && saved.settings && saved.settings.stats === true);
    } catch (e) { return false; }
  }
  function blocked() { return dnt || localHttp; }
  function blockReason() {
    if (dnt) return 'Do Not Track is on, so stats stay off';
    if (localHttp) return 'Stats stay off on this local page';
    return '';
  }
  function allowSend() { return live && !blocked() && statsOn(); }

  function load(src, cb) {
    var s = d.createElement('script'); s.src = src; s.async = true; s.crossOrigin = 'anonymous';
    s.onload = cb; s.onerror = function () {}; d.head.appendChild(s);
  }
  var onErr = function (e) { if (allowSend()) early.length < 10 && early.push(e.error || e.reason || e.message); };
  function listen() {
    if (listening) return;
    listening = true;
    w.addEventListener('error', onErr);
    w.addEventListener('unhandledrejection', onErr);
  }

  function startSentry() {
    load(SENTRY_SRC, function () {
      var S = w.Sentry; if (!S) return;
      S.init({
        dsn: SENTRY_DSN,
        sendDefaultPii: false,
        sampleRate: 1.0,
        maxBreadcrumbs: 20,
        initialScope: { tags: { game: GAME } },
        // Pass-and-play buttons include the name someone typed ("I'm Ava, show me"), so drop every UI breadcrumb.
        beforeBreadcrumb: function (b) { return b && b.category && b.category.indexOf('ui') === 0 ? null : b; },
        beforeSend: function (ev) {
          if (!allowSend()) return null;
          delete ev.user; delete ev.server_name;
          if (ev.request) { ev.request = { url: clean(ev.request.url), headers: { 'User-Agent': (ev.request.headers || {})['User-Agent'] } }; }
          if (ev.message) ev.message = scrub(ev.message);
          (ev.exception && ev.exception.values || []).forEach(function (x) { x.value = scrub(x.value); });
          (ev.breadcrumbs || []).forEach(function (b) { b.message = scrub(b.message); if (b.data && b.data.url) b.data.url = clean(b.data.url); });
          return ev;
        }
      });
      w.removeEventListener('error', onErr); w.removeEventListener('unhandledrejection', onErr);
      early.forEach(function (e) { e && allowSend() && S.captureException(e); }); early = [];
    });
  }

  function startPostHog() {
    load(PH_SRC, function () {
      var P = w.posthog; if (!P || !P.init) return;
      P.init(PH_KEY, {
        api_host: PH_HOST,
        person_profiles: 'never',          // anonymous only, never identified
        autocapture: false,                // no clicks / no input text
        capture_pageview: true,
        capture_pageleave: true,
        disable_session_recording: true,   // no session replay
        disable_surveys: true,
        capture_exceptions: false,         // errors go to Sentry only
        capture_performance: false,
        advanced_disable_feature_flags: true,
        disable_external_dependency_loading: true,
        respect_dnt: true,
        ip: false,
        mask_all_text: true,
        mask_all_element_attributes: true,
        persistence: 'localStorage',
        save_referrer: false,
        property_denylist: ['$referrer', '$referring_domain', '$initial_referrer', '$initial_referring_domain'],
        sanitize_properties: function (p) { ['$current_url', '$pathname'].forEach(function (k) { if (p[k]) p[k] = clean(p[k]); }); return p; },
        loaded: function (ph) {
          ph.register({ game: GAME });
          if (!allowSend()) { try { ph.opt_out_capturing(); } catch (e) {} return; }
          w.TM.event = function (name, props) { if (!allowSend()) return; try { P.capture(name, props || {}); } catch (e) {} };
          queued.forEach(function (x) { w.TM.event(x[0], x[1]); });
          queued = [];
        }
      });
    });
  }

  function go() {
    if (started || !allowSend()) return;
    started = true;
    listen();
    var idle = w.requestIdleCallback || function (f) { return setTimeout(f, 1500); };
    idle(function () { if (!allowSend()) { started = false; return; } startSentry(); startPostHog(); }, { timeout: 4000 });
  }

  w.TM = {
    event: function () {},
    blocked: function () { return blocked(); },
    blockReason: function () { return blockReason(); },
    setEnabled: function (on) {
      live = !!on && !blocked() && statsOn();
      if (!live) {
        w.TM.event = function () {};
        try { if (w.posthog && w.posthog.opt_out_capturing) w.posthog.opt_out_capturing(); } catch (e) {}
        return false;
      }
      try { if (w.posthog && w.posthog.opt_in_capturing) w.posthog.opt_in_capturing(); } catch (e) {}
      if (w.posthog && w.posthog.capture) {
        w.TM.event = function (name, props) { if (allowSend()) { try { w.posthog.capture(name, props || {}); } catch (e) {} } };
      } else {
        w.TM.event = function (name, props) { if (allowSend()) queued.length < 30 && queued.push([name, props]); };
        go();
      }
      return true;
    }
  };

  live = !blocked() && statsOn();
  if (live) {
    w.TM.event = function (name, props) { queued.length < 30 && queued.push([name, props]); };
    if (d.readyState === 'complete') go(); else w.addEventListener('load', go);
  }
})(window, document);
