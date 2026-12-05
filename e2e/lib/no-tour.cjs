// Tes e2e lama tidak berurusan dengan tur pengenalan akun baru: dialog tur otomatis ditutup (klik "Lewati") begitu muncul.
// Tahap 15 menguji tur itu sendiri dan TIDAK memuat berkas ini.
const { chromium } = require("playwright");
const SCRIPT = `new MutationObserver(() => {
  if (!document.querySelector('[data-testid="tour"]')) return;
  const b = [...document.querySelectorAll('[role="dialog"] button')].find((x) => /^(Lewati|Skip)$/.test(x.textContent.trim()));
  if (b) b.click();
}).observe(document, { childList: true, subtree: true });`;
const orig = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const browser = await orig(...a);
  const nc = browser.newContext.bind(browser);
  browser.newContext = async (...o) => { const c = await nc(...o); await c.addInitScript(SCRIPT); return c; };
  const np = browser.newPage.bind(browser);
  browser.newPage = async (...o) => { const p = await np(...o); await p.context().addInitScript(SCRIPT); return p; };
  return browser;
};
