// AdSense on the public site: what the admin's "ads" setting means for ads.txt and for the game pages.
// Used by /ads.txt and /ads-boot.js. The publisher ID and ad unit ID are public by nature (they appear in every ad tag).
import { readSetting } from './settings';
import type { D1Database } from './types';

export type AdsSetting = {
  enabled: boolean;
  client: string;
  unit: string;
  europe: boolean;
  spots: { side: boolean; strip: boolean; phone: boolean; band: boolean };
  extraTxt: string;
};

// Google asks for its certified consent message before ads run here.
const CONSENT = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH'.split(' '));
// No Google ads here (docs/ADS-DATA.md §5, §6).
const NEVER = new Set(['RU', 'BY']);

export const readAds = (db: D1Database): Promise<AdsSetting> => readSetting<AdsSetting>(db, 'ads');

/** ads.txt text, or '' when nothing is set. Google's line comes from the publisher ID. */
export function adsTxt(a: AdsSetting): string {
  const lines = [a.client ? `google.com, ${a.client}, DIRECT, f08c47fec0942fa0` : '', a.extraTxt ?? ''].filter(Boolean);
  return lines.length ? `${lines.join('\n')}\n` : '';
}

/** Ads run for this country? An unknown country is treated like Europe. */
export function adsAllowed(a: AdsSetting, country: string): boolean {
  return a.enabled === true && Boolean(a.unit) && codeAllowed(a, country);
}

/** The plain AdSense code (no ads) may load for this country: Google looks for it on the pages while it reviews the site. */
function codeAllowed(a: AdsSetting, country: string): boolean {
  if (!a.client || NEVER.has(country)) return false;
  return a.europe || (/^[A-Z]{2}$/.test(country) && country !== 'XX' && !CONSENT.has(country));
}

/** The small script pages with ads load first: it opens the ad boxes before the first paint, so nothing jumps later. */
export function bootScript(a: AdsSetting, country: string): string {
  if (!adsAllowed(a, country)) {
    // Ads off: only the code, no boxes and no ads (src/lib/ads.ts).
    return !a.enabled && codeAllowed(a, country) ? `window.pzAds=${JSON.stringify({ client: `ca-${a.client}`, unit: '' })};` : '/* no ads */';
  }
  const spots = (['side', 'strip', 'phone', 'band'] as const).filter((s) => a.spots?.[s]);
  if (!spots.length) return '/* no ads */';
  const data = JSON.stringify({ client: `ca-${a.client}`, unit: a.unit });
  return `window.pzAds=${data};document.documentElement.classList.add(${spots.map((s) => `'ads-${s}'`).join(',')});`;
}
