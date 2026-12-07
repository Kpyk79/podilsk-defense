// In a browser tab the site is only an install page; the game itself runs as the installed app.

/** 'ios' | 'mac' | 'android' | 'other' from the user agent (iPadOS reports itself as a Mac with touch). */
export function detectPlatform(ua, touchPoints = 0) {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ios';
  if (/Macintosh|Mac OS X/.test(ua)) return 'mac';
  if (/Android/.test(ua)) return 'android';
  return 'other';
}

/** True when running as an installed app (home screen / Dock / desktop window), not in a browser tab. */
export function isInstalledApp() {
  return navigator.standalone === true
    || ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some((m) => matchMedia(`(display-mode: ${m})`).matches);
}

// the browser offers its install dialog once; keep it for the button (must be caught early, before the page builds)
let deferred = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });

const SHARE = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 12v8h14v-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const GUIDES = {
  ios: {
    title: 'iPhone та iPad',
    steps: [
      'Відкрий цю сторінку в <b>Safari</b>.',
      `Натисни <b>«Поділитися»</b> ${SHARE} унизу екрана (на iPad — угорі).`,
      'Прокрути список і обери <b>«На початковий екран»</b>.',
      'Натисни <b>«Додати»</b> — на екрані з’явиться іконка гри. Запускай гру з неї.',
    ],
  },
  mac: {
    title: 'macOS',
    steps: [
      '<b>Safari</b> (macOS Sonoma і новіші): меню <b>«Файл» → «Додати в Dock»</b>, потім <b>«Додати»</b>. Гра з’явиться в Dock і в Launchpad.',
      '<b>Chrome</b> або <b>Edge</b>: натисни кнопку <b>«Встановити»</b> нижче або іконку встановлення в адресному рядку (монітор зі стрілкою). У Chrome також: меню <b>⋮ → «Трансляція, збереження й поширення» → «Встановити сторінку як застосунок»</b>.',
      'Firefox на Mac не вміє встановлювати застосунки — відкрий сторінку в Safari або Chrome.',
      'Запускай гру з Dock, Launchpad або папки «Програми».',
    ],
  },
};

export function showInstallPage() {
  const platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints);
  document.getElementById('loading')?.remove();
  const page = document.createElement('main');
  page.className = 'install';
  const guide = (key) => `<section class="guide${key === platform ? ' mine' : ''}" data-g="${key}">
      <h2>${GUIDES[key].title}${key === platform ? ' <span>твій пристрій</span>' : ''}</h2>
      <ol>${GUIDES[key].steps.map((s) => `<li>${s}</li>`).join('')}</ol></section>`;
  const order = platform === 'mac' ? ['mac', 'ios'] : ['ios', 'mac'];
  page.innerHTML = `
    <img src="icons/icon-192.png" alt="" width="96" height="96">
    <h1>Небо над Подільськом</h1>
    <p class="lead">Гра працює як застосунок: встанови її — вона запускатиметься на весь екран і без інтернету.</p>
    <button class="btn primary install-btn">Встановити</button>
    <p class="status" role="status"></p>
    <div class="guides">${order.map(guide).join('')}</div>
    <p class="credits">Карта © учасники OpenStreetMap (ODbL) · будівлі © Microsoft (ODbL) · рельєф: Mapzen / AWS Terrain Tiles · погода: Open-Meteo (CC BY 4.0) · звуки: Freesound (CC0)</p>`;
  document.body.appendChild(page);
  const status = page.querySelector('.status');

  page.querySelector('.install-btn').addEventListener('click', async () => {
    if (deferred) {
      deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      status.textContent = outcome === 'accepted' ? 'Встановлюється… Відкрий гру з іконки на робочому столі або в меню програм.' : 'Встановлення скасовано. Можна спробувати ще раз через меню браузера.';
      return;
    }
    // no install dialog in this browser (Safari, Firefox, or already installed): point to the manual steps
    const target = page.querySelector(`[data-g="${platform}"]`) ?? page.querySelector('.guides');
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.remove('flash');
    void target.offsetWidth; // restart the highlight animation
    target.classList.add('flash');
    status.textContent = platform === 'ios' || platform === 'mac'
      ? 'Цей браузер встановлює застосунки через меню — дивись кроки нижче.'
      : 'Браузер не показав вікно встановлення. Встанови через меню: у Chrome — ⋮ → «Трансляція, збереження й поширення» → «Встановити сторінку як застосунок», в Edge — … → «Програми» → «Установити цей сайт як програму». Якщо гру вже встановлено — запусти її з іконки.';
  });
  addEventListener('appinstalled', () => { status.textContent = 'Готово! Гру встановлено — запускай її з іконки.'; });
}
