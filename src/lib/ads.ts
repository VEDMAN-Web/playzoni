// Puts Google AdSense ads into the open ad boxes of a page. Runs only when /ads-boot.js set window.pzAds (admin, Ads
// screen). The ad code loads after the page, never blocks the game, and always asks for ads that are not personalised
// (docs/ADS-DATA.md §1). Each ad is asked for just before its box comes into view: ads that are really seen earn more, and
// the page stays light. Off the real domain the ads are test ads, so they never count.

type Queue = { push(x: object): unknown; requestNonPersonalizedAds?: number };

// Standard sizes that fit each box.
function sizeFor(box: HTMLElement): [number, number] {
  const width = box.clientWidth;
  if (box.dataset.ad === 'side') return [300, 250];
  if (box.dataset.ad === 'strip' || width >= 728) return [728, 90];
  if (box.dataset.ad === 'band') return width >= 336 ? [336, 280] : [300, 250];
  return width >= 320 ? [320, 100] : [300, 100];
}

function loadCode(client: string): void {
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  document.head.append(s);
}

function start(client: string, unit: string): void {
  const w = window as unknown as { adsbygoogle?: Queue };
  const queue = (w.adsbygoogle ??= [] as unknown as Queue);
  queue.requestNonPersonalizedAds = 1;
  // Ads are switched off: load only the code, so Google finds it while it reviews the site. No boxes, no ads.
  if (!unit) {
    loadCode(client);
    return;
  }
  const test = !/^(www\.)?playzoni\.com$/.test(location.hostname);
  let loaded = false;

  const fill = (box: HTMLElement): void => {
    const [width, height] = sizeFor(box);
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.cssText = `display:inline-block;width:${width}px;max-width:100%;height:${height}px`;
    ins.dataset.adClient = client;
    ins.dataset.adSlot = unit;
    if (test) ins.dataset.adtest = 'on';
    box.append(ins);
    (w.adsbygoogle ?? queue).push({});
    if (loaded) return;
    loaded = true;
    loadCode(client);
  };

  // A box that is not shown at this screen size never comes into view, so it never asks for an ad.
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        seen.unobserve(e.target);
        fill(e.target as HTMLElement);
      }
    },
    { rootMargin: '300px 0px' },
  );
  document.querySelectorAll<HTMLElement>('[data-ad]').forEach((box) => seen.observe(box));
}

export function startAds(): void {
  const cfg = (window as unknown as { pzAds?: { client: string; unit: string } }).pzAds;
  if (!cfg) return;
  const go = (): void => start(cfg.client, cfg.unit);
  if (document.readyState === 'complete') go();
  else addEventListener('load', go, { once: true });
}
