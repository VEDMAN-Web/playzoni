// Google Analytics (visitors shown in admin.sparkbetatech.com). A file, not an inline script, because the CSP blocks inline scripts.
// Only on the real site, never for visitors who chose "Do not measure me", no advertising features.
// Europe, the UK and Switzerland: no cookies are set, because the site has no consent banner yet.
(function () {
  if (!/^(www\.)?playzoni\.com$/.test(location.hostname)) return;
  try {
    if (navigator.globalPrivacyControl || localStorage.getItem('pz_no_track') === '1') return;
  } catch { /* storage blocked: carry on without it */ }
  const id = 'G-0WBMCYF9BS';
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  const no = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
  window.gtag('consent', 'default', { ...no, analytics_storage: 'denied', region: 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH'.split(' ') });
  window.gtag('consent', 'default', { ...no, analytics_storage: 'granted' });
  window.gtag('js', new Date());
  window.gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
  document.head.append(s);
})();
