// Ads screen: connect Google AdSense (publisher ID, ad unit ID), switch ads on or off, choose where they show, and see the
// live ads.txt. Saved instantly in the "ads" setting; /ads.txt and the game pages read it (functions/api/_lib/ads.ts).
import type { AdsSetting } from '../../functions/api/_lib/ads';
import { apiGet, apiPost, can, getMe } from './api';
import { field, showSaveResult } from './forms';
import { el } from './render';

// Small (i) button that opens a plain-English explanation under the field.
function help(label: string, text: string): HTMLElement {
  return el('details', { class: 'adm-info' }, el('summary', { 'aria-label': `Help: ${label}` }, 'i'), el('p', {}, text));
}

const check = (label: string, on: boolean, disabled: boolean): [HTMLElement, HTMLInputElement] => {
  const input = el('input', { type: 'checkbox', checked: on, disabled });
  return [el('label', { class: 'adm-check' }, input, el('span', {}, label)), input];
};

export async function startAdsExtras(target: HTMLElement): Promise<void> {
  const [me, settings] = await Promise.all([getMe(), apiGet<{ values: { ads?: Partial<AdsSetting> } }>('settings')]);
  const off = !can(me, 'owner');
  const ads = settings.values.ads ?? {};
  const spots = ads.spots ?? { side: true, strip: true, phone: true, band: true };

  const client = el('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: 'pub-1234567890123456', disabled: off });
  client.value = ads.client ?? '';
  const unit = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: '1234567890', disabled: off });
  unit.value = ads.unit ?? '';
  const extra = el('textarea', { rows: '4', spellcheck: 'false', placeholder: 'example.com, 12345, DIRECT, abc123', disabled: off });
  extra.value = ads.extraTxt ?? '';
  const [enabledRow, enabled] = check('Show ads on the site', ads.enabled === true, off);
  const [sideRow, side] = check('Computer: side box', spots.side, off);
  const [stripRow, strip] = check('Computer: wide strip below the game', spots.strip, off);
  const [phoneRow, phone] = check('Phone and tablet: below the game', spots.phone, off);
  const [bandRow, band] = check('Home, category and guide pages, and in the game text', spots.band !== false, off);
  const [europeRow, europe] = check('Show ads in Europe, the UK and Switzerland', ads.europe === true, off);

  const status = el('p', { class: 'adm-status', role: 'status' });
  const paint = (a: Partial<AdsSetting>): void => {
    status.textContent = a.enabled
      ? 'Ads are switched on. They show once Google has approved the site.'
      : a.client
        ? 'Publisher ID saved. In AdSense, choose the Ads.txt option to verify the site, then ask for a review.'
        : 'Not connected yet. Start with your Publisher ID.';
  };
  paint(ads);

  const txt = el('pre', { class: 'adm-pre' });
  const loadTxt = async (): Promise<void> => {
    const r = await fetch('/ads.txt', { cache: 'reload' }).catch(() => null);
    txt.textContent = r?.ok ? await r.text() : 'Empty. It fills in by itself when you save your Publisher ID.';
  };
  void loadTxt();

  const result = el('div', { 'aria-live': 'polite' });
  const form = el(
    'form',
    { class: 'adm-form' },
    el('h2', { class: 'adm-card-title' }, 'Google AdSense'),
    status,
    el('div', {}, field('Publisher ID', client), help('Publisher ID', 'In AdSense, open Account, then Settings, then Account information. Copy the ID that starts with pub- and paste it here. This connects your site to Google.')),
    el('div', {}, field('Ad unit ID', unit), help('Ad unit ID', 'After Google approves the site: in AdSense, open Ads, then By ad unit, then Display ads. Make one ad and copy the number after data-ad-slot. Only the number, not the whole code.')),
    el('div', {}, enabledRow, help('Show ads', 'Switch this on after Google approves the site. Switch it off any time: ads stop within a few minutes. Keep "Auto ads" off in AdSense, or Google may put ads in places that spoil the games.')),
    el('fieldset', { class: 'adm-fieldset' }, el('legend', { class: 'adm-label' }, 'Where ads show'), sideRow, stripRow, phoneRow, bandRow, help('Where ads show', 'Ads stay about 150 pixels or more away from the game. Google asks for this: ads that touch a game get wrong clicks, and Google can close the account for that.')),
    el('div', {}, europeRow, help('Europe', 'Google needs a consent message there first. In AdSense, open Privacy and messaging, make the European regulations message, and publish it. Then tick this box.')),
    el('div', {}, field('Other ads.txt lines', extra), help('Other ads.txt lines', 'Optional. If a game provider such as GameMonetize gives you ads.txt lines, paste them here, one per line. Google\'s own line is added for you.')),
    el('div', { class: 'adm-form-actions' }, el('button', { class: 'adm-btn adm-btn-primary', type: 'submit', disabled: off }, 'Save')),
    result,
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const value: AdsSetting = {
      enabled: enabled.checked,
      client: client.value,
      unit: unit.value,
      europe: europe.checked,
      spots: { side: side.checked, strip: strip.checked, phone: phone.checked, band: band.checked },
      extraTxt: extra.value,
    };
    try {
      const saved = await apiPost<{ value: AdsSetting; message: string }>('settings', { key: 'ads', value });
      client.value = saved.value.client;
      paint(saved.value);
      showSaveResult(result, { message: 'Saved. The site follows within a few minutes.' });
      void loadTxt();
    } catch (error) {
      showSaveResult(result, null, error);
    }
  });
  target.replaceChildren(
    el('section', { class: 'adm-card adm-section' }, form, off ? el('p', { class: 'adm-hint' }, 'Only the Owner can change this.') : ''),
    el('section', { class: 'adm-card adm-section' }, el('h2', { class: 'adm-card-title' }, 'Your ads.txt file'), el('p', { class: 'adm-hint' }, 'Google reads this at playzoni.com/ads.txt.'), txt),
  );
}
