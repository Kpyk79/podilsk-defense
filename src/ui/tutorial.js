// First-play coach: step-by-step tips for each mode (defence, arcade, PvP defence, PvP attack). A tip points at the
// button it is about and moves on by itself once the player does what it says; "Далі" skips ahead. Each mode's
// tips show once; the settings can bring them back. A step's done(base) compares with `base`, the state when the
// step came up, so a replay with units already placed still waits for the player; `alt` is what to point at when
// the step's own target is closed (the shop shut halfway, say). An `opt` step is left out when its button is not on
// screen in that mode.
import { ICON } from './icons.js';

const KEY = 'podilsk-tut-'; // + mode: '1' once that mode's tips were finished or skipped
const $ = (s) => document.querySelector(s);
const shown = (s) => { const e = $(s); return !!e && !e.hidden && e.offsetParent !== null; };

const CAM = { text: 'Перетягуй карту, щоб рухатись. Колесо миші або щипок — ближче й далі, права кнопка або два пальці — поворот. Напівпрозорі Пн, Сх, Пд, Зх показують сторони світу.' };
const buy = (game) => [
  { at: '.shopbtn:not(.atk)', text: 'Відкрий «Магазин»: гармати, ракети, дрони-перехоплювачі й РЕБ.', done: () => shown('.shop:not(.atk)') || !!$('.shopbtn.placing') },
  { at: '.shop:not(.atk) .grid', alt: '.shopbtn:not(.atk)', text: 'Вкладки вгорі — види зброї, на картці ціна й проти чого засіб добрий. Торкнись картки, щоб купити.', done: (b) => !!$('.shopbtn.placing') || game.units.length > b.units },
  { text: 'Тепер торкнись карти — на землі чи на даху. Засіб стане там і сам стрілятиме по всьому, що влетить у його радіус.', done: (b) => game.units.length > b.units },
  // placing goes on until cancelled (placement.js), and the "My AD" button hides meanwhile
  { at: '.shopbtn.placing', text: 'Кожен дотик до карти ставить ще один такий засіб. Досить? Торкнись кнопки «Ставимо…» внизу — розстановка закінчиться.', done: () => !$('.shopbtn.placing') },
  { at: '.minebtn:not(.atk)', text: '«Моє ППО» — усі твої засоби: прокачати, полагодити, перенести чи продати.' },
];
const MANUAL = (game) => [
  { at: '.attackbtn', text: 'Хвилю можна скласти самому. Відкрий «Атака».', done: () => shown('.attack.panel') },
  { at: '.attack.panel .seg', alt: '.attackbtn', text: 'Перемкни на «Ручна». «Автоматична» — гра сама посилює ворога щохвилі.', done: () => game.state.attackMode === 'manual' },
  { at: '.attack.panel .roster', alt: '.attackbtn', text: '«Хто летить»: кнопками − і + додай шахеди, ракети чи FPV у хвилю.' },
  { at: '.attack.panel .dial', alt: '.attackbtn', text: '«Звідки заходять» — торкнись сторони світу. Нижче — висота, як летять, темп пусків і захист від РЕБ; «Позначити на карті» задасть, куди саме бити. Закрий панель хрестиком — план збережеться.' },
];
const TOOLS = [
  { at: '.envbtn', opt: true, text: 'Кнопка з годинником — погода й налаштування. «Погода»: час доби, хмари, дощ, сніг, вітер — або реальна погода в Подільську. Вночі й у тумані бачать лише засоби з тепловізором — «Вплив на ППО» покаже, хто як. «Налаштування»: звук, позначки на карті, графіка й ці підказки.' },
  { at: '.editbtn', opt: true, text: '«Редактор» — додай на карту укриття, лікарні, зупинки, школи. Місто оживе: на сирену люди біжать в укриття, швидкі везуть поранених у лікарні.' },
  { at: '.speedbtn', opt: true, text: 'Прискорення: торкайся — ×1, ×2, ×4. Коли все під контролем, хвиля мине швидше; коли гаряче — поверни ×1.' },
];
const BAR = { at: '.pvpbar', text: 'Угорі — кімната, раунд і стан суперника. Кнопка «Поділитись» надішле код кімнати другу.' };

const STEPS = {
  defense: (game) => [CAM, ...buy(game), ...MANUAL(game), ...TOOLS,
    { at: '.actions > .primary', text: 'Готовий? Натисни «Хвиля». Дрони й ракети полетять на місто, а твоя техніка стрілятиме сама.', done: () => game.state.waveActive },
    { at: '.targets-tbl', text: 'Тут усі цілі в повітрі. Торкнись рядка чи дрона в небі — камера стежитиме за ним. Між хвилями докуповуй і прокачуй ППО. Вдалої оборони!' }],
  arcade: (game) => [CAM, ...buy(game), ...TOOLS,
    { at: '.actions > .primary', text: 'В аркаді хвилі йдуть самі щохвилини, і кожна сильніша; ця кнопка запускає наступну раніше. Збивай поспіль — росте комбо, заощаджене дає відсотки, а влучання в місто штрафують.' }],
  'pvp-def': (game) => [CAM, BAR, ...buy(game), ...TOOLS,
    { at: '.pvpready', text: 'Розставив ППО — натисни «Готовий до хвилі». Хвилі запускає суперник, і ти бачиш лише те, що вже летить.', done: () => !!$('.pvpready')?.textContent.startsWith('Чекаємо') }],
  'pvp-att': () => [CAM, BAR,
    { at: '.shopbtn.atk', text: 'Відкрий «Магазин»: дрони й ракети за бюджет атаки. Щораунду бюджет поповнюється.', done: () => shown('.shop.atk') },
    { at: '.shop.atk .kit', alt: '.shopbtn.atk', text: 'Захист від РЕБ — за доплату. Mesh-зв’язок виправляє курс, коли глушать GNSS; CRPA менше збивається з курсу. Увімкни потрібне — і далі всі покупки шахедів будуть із ним.' },
    { at: '.shop.atk .grid', alt: '.shopbtn.atk', text: 'Торкайся карток, щоб купувати: кожен дотик — ще один дрон в арсеналі.', done: () => !!$('.minebtn.atk .n') && !shown('.shop.atk') },
    { at: '.minebtn.atk', text: 'Відкрий «Арсенал» — там усе куплене.', done: () => shown('.arsenal') },
    { at: '.arsenal ul', alt: '.minebtn.atk', text: 'Кнопками − і + обери, скільки полетить у хвилі.', done: (b) => $('.arsenal .sum')?.textContent.startsWith('У наступній') && $('.arsenal .sum').textContent !== b.sum },
    { at: '.arsenal .dial', alt: '.minebtn.atk', text: 'Торкнись рядка, а потім сторони світу на колі — звідти зайдуть ці дрони; кожен вид може летіти зі свого боку. «Усім одразу» — один напрямок для всієї хвилі.' },
    { at: '.arsenal .plan [data-c="0"]', alt: '.minebtn.atk', text: 'Нижче — висота польоту, як летять (потоком, віялом, звідусіль) і темп пусків. Це для всієї хвилі.' },
    { at: '.markbtn', text: '«Цілі» — познач на карті, куди бити. Без позначок дрони самі обирають будинки.' },
    ...TOOLS,
    { at: '.actions > .primary:not(.pvpready)', text: 'Коли оборона готова, натисни «Атака». ППО суперника ти не бачиш — лише свої дрони й те, що вони зруйнували.' }],
};

const seen = (mode) => { try { return localStorage.getItem(KEY + mode) === '1'; } catch { return false; } };
/** Main menu settings: show every mode's tips again. */
export function resetTutorial() {
  try { Object.keys(STEPS).forEach((m) => localStorage.removeItem(KEY + m)); } catch { /* private mode */ }
}

export function createTutorial({ game }) {
  const box = document.createElement('div');
  box.className = 'tut panel';
  box.hidden = true;
  box.setAttribute('role', 'status');
  box.innerHTML = `<div class="top"><small class="n"></small><button class="skip">Пропустити</button></div><p></p><button class="small next">Далі ${ICON.play}</button>`;
  const spot = document.createElement('div'); // dims the screen around the button a tip is about; taps go through
  spot.className = 'tut-spot';
  spot.hidden = true;
  document.body.append(spot, box);
  const done = new Set(); // finished this session, in case storage is blocked
  let mode = null, steps = [], i = 0, raf = 0, last = 0, base = {}, scrolled = null;

  function show() {
    const st = steps[i];
    base = { units: game.units.length, sum: $('.arsenal .sum')?.textContent ?? '' };
    last = 0;
    box.querySelector('.n').textContent = `Крок ${i + 1} з ${steps.length}`;
    box.querySelector('p').textContent = st.text;
    box.querySelector('.next').firstChild.textContent = i === steps.length - 1 ? 'Зрозуміло ' : 'Далі ';
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const st = steps[i];
    if (now - last > 250) { last = now; if (st.done?.(base)) return next(); } // the player did what it said
    const el = [st.at, st.alt].map((q) => q && $(q)).find((e) => e && e.offsetParent !== null && e.getClientRects().length);
    if (el && el !== scrolled) { scrolled = el; el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } // inside a panel it may sit below the fold
    const r = el?.getBoundingClientRect();
    spot.hidden = !r;
    if (r) Object.assign(spot.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
    box.classList.toggle('low', !!r && innerHeight - r.bottom > r.top); // the tip goes where there is more room: away from what it points at
  }
  function next() {
    if (++i < steps.length) return show();
    stop(true);
  }
  function stop(finished = false) {
    if (!mode) return;
    if (finished) { done.add(mode); try { localStorage.setItem(KEY + mode, '1'); } catch { /* shown again next time */ } }
    cancelAnimationFrame(raf);
    box.hidden = spot.hidden = true;
    document.body.classList.remove('tut-on');
    mode = null;
  }
  function start(m, again = false) {
    if (m === mode || !STEPS[m] || (!again && (done.has(m) || seen(m)))) return;
    stop();
    mode = m; steps = STEPS[m](game).filter((st) => !st.opt || shown(st.at)); i = 0;
    box.hidden = false;
    document.body.classList.add('tut-on');
    show();
    raf = requestAnimationFrame(frame);
  }
  box.querySelector('.next').addEventListener('click', next);
  box.querySelector('.skip').addEventListener('click', () => stop(true));

  // which mode is on: PvP knows its side only once the room answers
  const current = () => {
    const b = document.body.classList;
    return b.contains('pvp-att') ? 'pvp-att' : b.contains('pvp-def') ? 'pvp-def' : shown('.pvpbar') ? null : game.state.mode;
  };
  // a game starting (the menu closed) shows its mode's tips once; a saved game carried on (wave > 0) is no new player's
  setInterval(() => {
    if (document.body.classList.contains('in-menu')) return stop();
    const m = current();
    if (m && (m.startsWith('pvp') || game.state.wave === 0)) start(m);
  }, 500);

  return {
    /** Settings: show this mode's tips (or mode `m`'s) again from the first step. */
    replay: (m = current()) => { if (m) { stop(); start(m, true); } },
  };
}
