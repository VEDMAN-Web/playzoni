// Puts Google AdSense ads into the open ad boxes of a game page. Runs only when /ads-boot.js set window.pzAds (admin,
// Ads screen). The ad code loads after the page, never blocks the game, and always asks for ads that are not
// personalised (docs/ADS-DATA.md §1). Off the real domain the ads are test ads, so they never count.

type Queue = { push(x: object): unknown; requestNonPersonalizedAds?: number };

// Standard sizes that fit each box.
function sizeFor(box: HTMLElement): [number, number] {
  if (box.dataset.ad === 'side') return [300, 250];
  if (box.dataset.ad === 'strip') return [728, 90];
  return box.clientWidth >= 728 ? [728, 90] : box.clientWidth >= 320 ? [320, 100] : [300, 100];
}

function fill(client: string, unit: string): void {
  const w = window as unknown as { adsbygoogle?: Queue };
  const boxes = Array.from(document.querySelectorAll<HTMLElement>('[data-ad]')).filter((b) => b.clientWidth > 0);
  if (!boxes.length) return;
  const queue = (w.adsbygoogle ??= [] as unknown as Queue);
  queue.requestNonPersonalizedAds = 1;
  const test = !/^(www\.)?playzoni\.com$/.test(location.hostname);
  for (const box of boxes) {
    const [width, height] = sizeFor(box);
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.cssText = `display:inline-block;width:${width}px;max-width:100%;height:${height}px`;
    ins.dataset.adClient = client;
    ins.dataset.adSlot = unit;
    if (test) ins.dataset.adtest = 'on';
    box.append(ins);
    queue.push({});
  }
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  document.head.append(s);
}

export function startAds(): void {
  const cfg = (window as unknown as { pzAds?: { client: string; unit: string } }).pzAds;
  if (!cfg) return;
  const go = (): void => fill(cfg.client, cfg.unit);
  if (document.readyState === 'complete') go();
  else addEventListener('load', go, { once: true });
}
