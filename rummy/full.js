// The one purchase, for whichever store the game came from. Knows nothing about the game or the screen.
// Phone apps set window.vmcStore before this file runs. Everything a phone app has to provide:
//   model: 'unlock' (the purchase opens the full game) or 'ads' (everything is open, the purchase removes ads)
//   check(): Promise of { owned: true or false, price: the store's own text, such as '$2.99' }. Rejects if the store can't be reached.
//     It may add early: true when the store itself knows that this person got the game while it was free.
//   buy(): Promise of 'bought', 'cancelled' or 'waiting' (someone else must approve it). Rejects if it fails.
//   restore(): optional, the same answer as check(). Runs when the player presses "Restore purchase".
// The app shows and hides its own ads, since it knows what is owned. If ownership changes later, it calls window.vmcStoreChanged().
// With no item in store.js nothing is for sale, so the Microsoft Store is never asked and everything is open.
// Whoever had the game while everything was free keeps everything. store.js says wasFree: true in a copy that sells what was free there before.
// Such a copy looks for a saved game the first time it opens, and remembers the answer, so a new player's own saves don't count later.
// The Microsoft Store is reached through the Digital Goods API, which only exists in the app installed from there.
function FullGame(store, key, changed) {
  const MS = 'https://store.microsoft.com/billing', app = window.vmcStore || null;
  let owned = false, price = '', service = null, detail = null, buying = false;
  try { owned = localStorage.getItem(key) === '1'; } catch { /* storage blocked: ask the store each time */ }
  const set = (v) => { owned = v; try { if (v) localStorage.setItem(key, '1'); else localStorage.removeItem(key); } catch { /* as above */ } };

  // key is the saved game's own name with -full at the end.
  const KEPT = key.replace(/-full$/, '-early');
  let early = false;
  const keep = (v) => { early = v; try { localStorage.setItem(KEPT, v ? '1' : '0'); } catch { /* as above */ } };

  const ways = {
    app: { async check() { const r = await app.check(); price = r.price || ''; if (store.wasFree && r.early === true) keep(true); set(r.owned === true); }, async restore() { const r = await (app.restore ? app.restore() : app.check()); price = r.price || price; if (store.wasFree && r.early === true) keep(true); set(r.owned === true); }, buy: () => app.buy() },
    microsoft: {
      async check() {
        service = await getDigitalGoodsService(MS);
        const mine = await service.listPurchases(); set(mine.some((p) => p.itemId === store.item));
        [detail] = await service.getDetails([store.item]);
        price = detail ? new Intl.NumberFormat(navigator.language, { style: 'currency', currency: detail.price.currency }).format(detail.price.value) : '';
      },
      async buy() {
        if (!detail) await this.check();
        if (owned) return 'bought';
        if (!detail) throw Error('not for sale');
        const ask = new PaymentRequest([{ supportedMethods: MS, data: { sku: store.item } }], { total: { label: detail.title || 'Full game', amount: { currency: detail.price.currency, value: String(detail.price.value) } } });
        try { const done = await ask.show(); await done.complete('success'); return 'bought'; } catch (e) {
          // Buying something already owned also ends here, so ask the store before giving up.
          await this.check().catch(() => {}); if (owned) return 'bought';
          if (e.name === 'AbortError') return 'cancelled'; throw e;
        }
      },
    },
    trial: { async check() {}, async buy() { return 'bought'; } },
  };
  const way = app ? ways.app : store.trial ? ways.trial : store.item && 'getDigitalGoodsService' in window ? ways.microsoft : null;

  if (!way && !store.link) keep(true); // Nothing is for sale here, so note that this player had it free.
  else if (store.wasFree) try {
    const was = localStorage.getItem(KEPT);
    if (was === null) keep(localStorage.getItem(key.replace(/-full$/, '')) !== null); else early = was === '1';
  } catch { /* storage blocked: nothing shows that they had it before */ }

  // Asks the store what is owned. When it can't be reached, the last known answer stands.
  async function ask(how) {
    if (!way) return false;
    let reached = true;
    try { await (way[how] || way.check).call(way); } catch { reached = false; }
    changed(); return reached;
  }
  const check = () => ask('check');
  // Answers 'bought', 'cancelled', 'waiting' or 'failed'.
  async function buy() {
    if (!way || buying) return 'cancelled';
    buying = true; let r;
    try { r = await way.buy(); } catch { r = 'failed'; }
    buying = false; if (r === 'bought') set(true);
    changed(); return r;
  }
  addEventListener('online', check); window.vmcStoreChanged = check;
  // In an ordinary browser the Microsoft Store answers no, so this copy can't take the purchase.
  const sells = () => !!way && (way !== ways.microsoft || !!service);
  return {
    get owned() { return owned; }, get price() { return price; },
    ads: !!app && app.model === 'ads', trial: way === ways.trial, link: way && way !== ways.microsoft ? '' : store.link, asks: !!way,
    get sells() { return sells(); },
    // With no store and no store page to send people to, nothing is locked.
    get open() { return owned || early || (!!app && app.model === 'ads') || (!sells() && !store.link); },
    check, buy, restore: () => ask('restore'), forget() { if (way === ways.trial) { set(false); changed(); } },
  };
}
if (typeof module !== 'undefined') module.exports = FullGame;
