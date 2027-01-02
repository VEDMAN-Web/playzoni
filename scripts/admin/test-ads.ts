// AdSense: the setting's checks, ads.txt, and which countries get ads (functions/api/_lib/ads.ts).
import { onRequestGet as adsTxtGet } from '../../functions/ads.txt';
import { adsAllowed, adsTxt, bootScript, type AdsSetting } from '../../functions/api/_lib/ads';
import { SETTINGS } from '../../functions/api/_lib/settings';
import type { PagesContext } from '../../functions/api/_lib/types';
import { finish, same } from '../test-kit';
import { openDb } from './d1-shim';

const ID = 'pub-1234567890123456';
const all = { side: true, strip: true, phone: true, band: true };
const check = (v: unknown): unknown => SETTINGS.ads.check(v);
const on = check({ enabled: true, client: `ca-${ID}`, unit: '1234567890', spots: all }) as AdsSetting;
same(on.client, ID, 'ca- in front of the ID is removed');
same(typeof check({ client: 'hello' }), 'string', 'wrong publisher ID refused');
same(typeof check({ client: ID, unit: '"><script>' }), 'string', 'wrong unit ID refused');
same(typeof check({ enabled: true, client: ID }), 'string', 'cannot switch on without an ad unit');
same(typeof check({ client: ID, extraTxt: 'not a line' }), 'string', 'wrong ads.txt line refused');

same(adsTxt(on), `google.com, ${ID}, DIRECT, f08c47fec0942fa0\n`, 'ads.txt has the Google line');
same(adsTxt(check({ client: ID, extraTxt: 'x.com, 1, RESELLER' }) as AdsSetting).split('\n').length, 3, 'other lines are added');

same(adsAllowed(on, 'IN'), true, 'India gets ads');
same(['DE', 'GB', 'CH', 'XX', ''].map((c) => adsAllowed(on, c)), [false, false, false, false, false], 'Europe and unknown countries wait for the consent message');
same(adsAllowed({ ...on, europe: true }, 'DE'), true, 'Europe on when the owner ticks it');
same(adsAllowed({ ...on, europe: true }, 'RU'), false, 'never in Russia');
same(bootScript({ ...on, enabled: false }, 'IN'), `window.pzAds={"client":"ca-${ID}","unit":""};`, 'switch off: only the code for Google, no boxes');
same(['DE', 'RU', 'XX'].map((c) => bootScript({ ...on, enabled: false }, c)), ['/* no ads */', '/* no ads */', '/* no ads */'], 'switch off: no code in Europe, Russia or unknown countries');
same(bootScript({ enabled: true, slots: {} } as unknown as AdsSetting, 'IN'), '/* no ads */', 'an old saved value is safe');
same(bootScript(on, 'IN').includes(`ca-${ID}`), true, 'boot script carries the client');
same(bootScript(on, 'IN').includes("'ads-band'"), true, 'the places between sections open too');
same(bootScript({ ...on, spots: { side: true, strip: true, phone: true } } as unknown as AdsSetting, 'IN').includes('ads-band'), false, 'an old saved value keeps the new places closed');

const db = openDb();
const get = (): Promise<Response> => adsTxtGet({ request: new Request('https://playzoni.com/ads.txt'), env: { DB: db }, params: {}, data: {}, next: async () => new Response(), waitUntil: () => undefined } as PagesContext);
same((await get()).status, 404, 'no ads.txt before an ID is saved');
await db.prepare("INSERT INTO settings (key, value) VALUES ('ads', ?)").bind(JSON.stringify(on)).run();
same(await (await get()).text(), adsTxt(on), 'ads.txt is live after saving');
finish('test-ads');
