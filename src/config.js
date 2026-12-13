// All balance numbers. Units: metres, seconds, m/s.
// Ranges are shortened versus real life so every system fits a town-sized map.
export const CONFIG = {
  startMoney: 12000,
  waveReward: 3000,
  rewardPerSafePercent: 40,
  losePopulationPercent: 50,
  // PvP (test): the attack wins once this much of the town is gone, the defence by lasting all the rounds
  pvp: { rounds: 6, losePercent: 40, defenseStart: 5000, budgetStart: 1000, budgetStep: 400, meshPrice: 0.3, crpaPrice: 0.25 }, // *Price: share of a drone's price added by that EW protection (arsenal.js)
  repairPerBuilding: 150, repairPerPerson: 16, // ₴ to rebuild a fully ruined home: per building plus per resident; scaled by the damage
  mapHalfSize: 3800,
  placeHalfSize: 4300, // units can go anywhere on the mapped ground
  minDefenseSpacing: 20,
  sellRefund: 0.5, // share of the price returned when a unit is sold after the first attack
  redeployTime: 20, // s to pack up and deploy again (plus driving at ~15 m/s)
  // arcade mode (game/arcade.js): endless quicker waves, combo, interest, fines, upgrades
  arcade: {
    startMoney: 4000, // enough for a gun and a cheap missile system, or two drone teams: the first buy is a choice
    breakSec: 25, // pause between waves before the next one starts by itself (the wave button starts it sooner)
    density: 1.25, pace: 0.5, // more attackers, launched closer together
    densityStart: 0.8, densityStep: 0.1, // the power builds up: x0.8 of the defence's wave at first, full density by wave 6
    comboWindow: 4, comboStep: 3, comboMax: 5, // kills within 4 s chain; +x1 every 3 kills
    comboMoney: 0.25, // the combo multiplies points fully, money only by this share of it (x5 -> x2 money)
    interest: 0.1, interestCap: 2000,
    // fines follow the real harm: finePerPercent for each 1% of the town's homes lost, at most fineCap a wave;
    // a wave that costs the town under cleanBelow % pays cleanBonus. The run is lost at losePercent of the town gone.
    finePerPercent: 3000, fineCap: 3000, cleanBonus: 1500, cleanBelow: 0.1, losePercent: 10,
    upgradeShare: 0.6, maxLevel: 3, // level n -> n+1 costs 60% of the price times n
    // cunning: the share of attackers that take an unusual path (drones.js tricks): from wave cunningFrom, +cunningStep a wave, up to cunningMax
    cunningFrom: 3, cunningStep: 0.08, cunningMax: 0.7,
  },
  spawnRadius: 5200,
  spawnInterval: 2.2,
  gravity: 9.81,

  // kind: gun (ballistic rounds) | missile (guided interceptors) | drone (interceptor drones) | ew (jamming)
  // sensor: eye (naked eye) | thermal (thermal sight) | ir (heat-seeking missile) | radar | fpv (operator camera)
  // Imperfections: reaction (s from detection to first shot), jamChance per burst/launch (stoppage, jamTime s),
  // mag/magReload for guns, missile.failChance (motor/guidance failure: it falls on the city).
  // ttx: real-world figures shown to the player; game ranges are scaled down to fit the town.
  // The dearer the system, the better it is: it reaches higher (maxAlt), takes faster targets (maxSpeed, m/s) and breaks less.
  // reserve (rounds) / spare (missiles, interceptors): ammunition carried beyond the loaded magazine or launcher; the supply
  // run refills it after every wave. breakChance: odds that one burst or launch breaks the system (growing with use),
  // repairTime: s the crew needs to fix it by itself; the player can pay for a quick repair.
  defenses: {
    rifle: {
      kind: 'gun', name: 'Стрілець з АК-47', short: 'АК', model: 'soldier', group: 'ППО', sensor: 'eye',
      vs: ['FPV'], // shown in the shop: what it is good against
      desc: '7,62×39. Найдешевше, але влучити в шахед майже неможливо. Вночі бачить лише впритул.',
      ttx: ['Калібр 7,62×39 мм', 'Темп 600 постр./хв', 'Поч. швидкість 715 м/с', 'Ефективно по повітрю до 400 м', 'Магазин 30 набоїв'],
      cost: 150, range: 400, maxAlt: 400, maxSpeed: 45, muzzleSpeed: 715, fireInterval: 0.1, burst: 5, burstPause: 1.3,
      spread: 0.012, damage: 1, turnRate: 3, tracerEvery: 3, sound: [1, 0.7],
      reaction: 2, jamChance: 0.02, jamTime: 4, mag: 30, magReload: 3.5, reserve: 150,
    },
    shotgun: {
      kind: 'gun', name: 'Група з дробовиками', short: 'ДРБ', model: 'soldier', group: 'ППО', sensor: 'eye',
      vs: ['FPV', 'FPV на оптоволокні'], // shown in the shop: what it is good against
      desc: 'Остання лінія проти FPV, зокрема на оптоволокні: хмара дробу на 100 м. Проти шахедів марна.',
      ttx: ['Помпова рушниця 12 калібру', 'Дріб 9 шротин', 'Ефективно до 60–100 м', 'Магазин 8 набоїв', 'Діє на FPV з оптоволокном, якого не бере РЕБ'],
      cost: 300, range: 110, maxAlt: 100, muzzleSpeed: 420, fireInterval: 0.55, burst: 2, burstPause: 0.9, pellets: 9,
      spread: 0.035, damage: 1, turnRate: 4, tracerEvery: 1, sound: [1.4, 0.6],
      reaction: 0.8, jamChance: 0.01, jamTime: 3, mag: 8, magReload: 5, reserve: 40, targets: ['fpv'],
    },
    // three mobile fire groups, by machine gun; 'mg' keeps its key for saved games. twin: a second gun at the top upgrade level (arcade.js twinned)
    mgPkm: {
      kind: 'gun', name: 'МВГ з ПКМ', short: 'МВГ-П', model: 'mgTruckPkm', group: 'ППО', sensor: 'thermal', twin: true,
      vs: ['FPV', 'Шахеди зблизька', 'вночі'], // shown in the shop: what it is good against
      desc: 'Найдешевша мобільна група: єдиний кулемет 7,62 мм на пікапі з тепловізором. Швидко повертається, але б’є лише зблизька, і шахеду треба багато влучань.',
      ttx: ['ПКМ 7,62×54 мм', 'Темп 650 постр./хв', 'Поч. швидкість 825 м/с', 'По повітрю — до 500 м', 'Стрічка 100 набоїв', 'Тепловізор — працює вночі', 'Не наздоганяє швидкі цілі: реактивні Герані й ракети', 'На найвищому рівні прокачки — спарений: удвічі швидший вогонь'],
      cost: 500, range: 800, maxAlt: 450, maxSpeed: 70, muzzleSpeed: 825, fireInterval: 0.09, burst: 12, burstPause: 0.7,
      spread: 0.006, damage: 0.8, turnRate: 2.8, tracerEvery: 3, sound: [1.5, 0.6],
      reaction: 1.2, jamChance: 0.01, jamTime: 4, mag: 100, magReload: 7, reserve: 600, breakChance: 0.008, repairTime: 30,
    },
    mgDshk: {
      kind: 'gun', name: 'МВГ з ДШК', short: 'МВГ-Д', model: 'mgTruckDshk', group: 'ППО', sensor: 'thermal', twin: true,
      vs: ['Шахеди', 'FPV', 'вночі'], // shown in the shop: what it is good against
      desc: 'Великокаліберний ДШК 12,7 мм на пікапі з тепловізором. Б’є далі й сильніше за ПКМ, але стрічка коротка — частіше перезаряджається.',
      ttx: ['ДШК 12,7×108 мм', 'Темп 600 постр./хв', 'Поч. швидкість 860 м/с', 'По повітрю до 2,4 км (у грі — по цілях до 600 м)', 'Стрічка 50 набоїв', 'Тепловізор — працює вночі', 'Не наздоганяє швидкі цілі: реактивні Герані й ракети', 'На найвищому рівні прокачки — спарений: удвічі швидший вогонь'],
      cost: 700, range: 1100, maxAlt: 600, maxSpeed: 70, muzzleSpeed: 860, fireInterval: 0.1, burst: 10, burstPause: 0.9,
      spread: 0.005, damage: 1.5, turnRate: 2.2, tracerEvery: 2, sound: [1.1, 0.8],
      reaction: 1.5, jamChance: 0.02, jamTime: 6, mag: 50, magReload: 9, reserve: 400, breakChance: 0.012, repairTime: 45,
    },
    mg: {
      kind: 'gun', name: 'МВГ з Браунінгом', short: 'МВГ-Б', model: 'mgTruck', group: 'ППО', sensor: 'thermal', twin: true,
      vs: ['Шахеди', 'FPV', 'вночі'], // shown in the shop: what it is good against
      desc: 'Браунінг M2 12,7 мм на пікапі з тепловізором і прожектором — найсильніша мобільна група: найдалі й найточніше. Основа нічної ППО проти шахедів і FPV; швидкі реактивні Герані їй не під силу.',
      ttx: ['M2 Browning 12,7×99 мм', 'Темп 550 постр./хв', 'Поч. швидкість 890 м/с', 'Ефективно по повітрю до 1,5 км (у грі — по цілях до 700 м)', 'Стрічка 100 набоїв', 'Тепловізор — працює вночі', 'Не наздоганяє швидкі цілі: реактивні Герані й ракети', 'На найвищому рівні прокачки — спарений: удвічі швидший вогонь'],
      cost: 900, range: 1300, maxAlt: 700, maxSpeed: 70, muzzleSpeed: 890, fireInterval: 0.11, burst: 14, burstPause: 0.9,
      spread: 0.004, damage: 1.5, turnRate: 2.2, tracerEvery: 2, sound: [1.15, 0.8],
      reaction: 1.5, jamChance: 0.015, jamTime: 6, mag: 100, magReload: 10, reserve: 600, breakChance: 0.012, repairTime: 45,
    },
    zu23: {
      kind: 'gun', name: 'ЗУ-23-2', short: 'ЗУ', model: 'zu23', group: 'ППО', sensor: 'eye',
      vs: ['Шахеди', 'FPV'], // shown in the shop: what it is good against
      desc: 'Спарена 23-мм зенітка з оптичним прицілом. Щільний вогонь удень, вночі майже сліпа.',
      ttx: ['2 × 23×152 мм', 'Темп 2 × 1000 постр./хв', 'Поч. швидкість 970 м/с', 'Похила дальність 2,5 км, висота 1,5 км', 'БК 2 × 50 у коробах', 'Оптичний приціл ЗАП-23', 'Не наздоганяє Герань-5 і ракети: надто швидкі'],
      cost: 2400, range: 2200, maxAlt: 1200, maxSpeed: 125, muzzleSpeed: 970, fireInterval: 0.03, burst: 24, burstPause: 1.4,
      spread: 0.005, damage: 2, turnRate: 1.6, tracerEvery: 2, sound: [0.72, 1],
      reaction: 2.5, jamChance: 0.03, jamTime: 8, mag: 100, magReload: 15, reserve: 400, breakChance: 0.01, repairTime: 60,
    },
    gepard: {
      kind: 'gun', name: 'Gepard', short: 'GPD', model: 'gepard', group: 'ППО', sensor: 'radar',
      vs: ['Шахеди', 'будь-яка погода'], // shown in the shop: what it is good against
      desc: '35-мм гармати з радаром. Найкращий проти шахедів у будь-яку погоду, але БК швидко закінчується.',
      ttx: ['2 × Oerlikon KDA 35×228 мм', 'Темп 2 × 550 постр./хв', 'Поч. швидкість 1175 м/с', 'Дальність 3,5–4 км, висота 3 км', 'БК 640 пострілів', 'Радар виявлення 15 км + радар супроводу', 'Крилату ракету Х-101 наздогнати не встигає'],
      cost: 9000, range: 3500, maxAlt: 3000, maxSpeed: 200, muzzleSpeed: 1175, fireInterval: 0.055, burst: 16, burstPause: 0.5,
      spread: 0.0022, damage: 3, turnRate: 2.8, tracerEvery: 2, sound: [0.6, 1.1], radar: true,
      reaction: 1, jamChance: 0.008, jamTime: 10, mag: 640, magReload: 60, reserve: 1280, breakChance: 0.004, repairTime: 90,
    },
    skynex: {
      kind: 'gun', name: 'Skynex', short: 'SKX', model: 'gepard', group: 'ППО', sensor: 'radar',
      vs: ['Реактивні Герані', 'Шахеди'], // shown in the shop: what it is good against
      desc: '35-мм гармати з програмованими снарядами AHEAD: кожен вибухає хмарою вольфрамових кульок перед ціллю. Найкраща гармата проти реактивних Гераней.',
      ttx: ['Revolver Gun Mk3, 35×228 мм AHEAD', 'Темп 1000 постр./хв', 'Дальність 4 км', 'Підрив снаряда перед ціллю: 152 суббоєприпаси', 'Радар X-TAR3D'],
      cost: 14000, range: 4000, maxAlt: 3000, muzzleSpeed: 1050, fireInterval: 0.06, burst: 8, burstPause: 0.6, airburst: 7,
      spread: 0.002, damage: 3, turnRate: 3.2, tracerEvery: 2, sound: [0.55, 1.1], radar: true,
      reaction: 0.8, jamChance: 0.006, jamTime: 10, mag: 252, magReload: 45, reserve: 756, breakChance: 0.003, repairTime: 90,
    },
    interceptors: {
      kind: 'drone', name: 'Група з дронами-перехоплювачами', short: 'ДП', model: 'interceptorVan', group: 'ППО', sensor: 'fpv',
      vs: ['Шахеди'], // shown in the shop: what it is good against (too slow for the jet Geran)
      desc: 'Розрахунок запускає одноразові перехоплювачі типу P1-SUN / Sting: вони не повертаються — таранять ціль або самоліквідуються. Не літають у сильний вітер і грозу.',
      ttx: ['Тип: P1-SUN (SkyFall), Sting (Wild Hornets)', 'Швидкість до 310 км/год', 'Стеля до 5 км', 'Радіус 15–23 км (у грі 3,2 км)', 'БЧ ~800 г', 'Одноразові: назад не повертаються', 'Розрахунок веде 2 дрони одночасно', 'Ліміт вітру 14 м/с'],
      cost: 1800, range: 3200, maxAlt: 5000, stock: 6, spare: 8, pilots: 2, rebuild: 18, launchInterval: 2.5, reaction: 4, breakChance: 0.012, repairTime: 40, // pilots: drones flown at once
      drone: { speed: 86, accel: 30, turnRate: 3.2, killChance: 0.7, battery: 300, radius: 4 },
    },
    jetInterceptors: {
      kind: 'drone', name: 'Група швидкісних перехоплювачів', short: 'ШП', model: 'jetInterceptorVan', group: 'ППО', sensor: 'fpv',
      vs: ['Герань-4', 'Герань-5'], targets: ['jet'], // only the jet Geran: wasted on slow shaheds
      desc: 'Реактивні дрони-перехоплювачі для швидких цілей: наздоганяють Герань-4 і Герань-5, на які звичайні перехоплювачі не встигають. Дорогі й одноразові, тому по Шахедах не працюють.',
      ttx: ['Тип: дрон-перехоплювач з реактивним двигуном', 'Швидкість до 720 км/год', 'Стеля до 6 км', 'Радіус ~10 км (у грі 3,5 км)', 'Одноразові: назад не повертаються', 'Розрахунок веде 2 дрони одночасно', 'Ліміт вітру 14 м/с'],
      cost: 7500, range: 3500, maxAlt: 6000, stock: 4, spare: 4, pilots: 2, rebuild: 30, launchInterval: 3, reaction: 4, breakChance: 0.006, repairTime: 60,
      drone: { speed: 200, accel: 80, turnRate: 2.6, killChance: 0.75, battery: 90, radius: 5, jet: true },
    },
    manpads: {
      kind: 'missile', name: 'ПЗРК', short: 'ПЗРК', model: 'manpadsTeam', group: 'ППО', sensor: 'ir',
      vs: ['Реактивні Герані', 'Шахеди зблизька'], // shown in the shop: what it is good against
      desc: 'Stinger з тепловою ГСН. Шахед гріється слабко — захоплює його лише зблизька. Хмари й дощ заважають.',
      ttx: ['FIM-92 Stinger', 'Дальність 4–5 км, висота до 3,8 км', 'Швидкість ~2,2 Маха (750 м/с)', 'Охолоджувана пасивна ІЧ-ГСН', 'Готовність до пуску кілька секунд', 'Не дістає високих цілей'],
      cost: 2600, range: 4000, maxAlt: 3500, salvo: 1, reload: 14, turnRate: 2.5, launchSize: 0.5,
      reaction: 5, jamChance: 0.05, jamTime: 6, irVsShahed: 0.55, spare: 3, breakChance: 0.006, repairTime: 30,
      missile: { accel: 420, maxSpeed: 750, navGain: 4, maxG: 22, life: 9, fuse: 4, damage: 8, size: 0.6, failChance: 0.15 },
    },
    sam: {
      kind: 'missile', name: 'IRIS-T SLM', short: 'IRIS', model: 'sam', group: 'ППО', sensor: 'radar',
      vs: ['Шахеди', 'Реактивні Герані', 'Ракети'], // shown in the shop: what it is good against
      desc: 'ЗРК середньої дальності: радар + ракети з тепловою ГСН. Далеко й точно, але ракети дорогі.',
      ttx: ['Ракета IRIS-T SL', 'Дальність 40 км (у грі 6 км)', 'Висота до 20 км', 'Швидкість 3 Маха', '8 ракет на пусковій', 'Радар TRML-4D, 250 км'],
      cost: 6000, range: 6000, minAlt: 30, salvo: 8, reload: 40, turnRate: 1.2, launchSize: 1, radar: true,
      reaction: 6, jamChance: 0.02, jamTime: 15, spare: 8, breakChance: 0.004, repairTime: 90,
      missile: { accel: 300, maxSpeed: 1000, navGain: 4, maxG: 40, life: 14, fuse: 12, damage: 10, size: 1, failChance: 0.05 },
    },
    patriot: {
      kind: 'missile', name: 'Patriot', short: 'PAC', model: 'patriot', group: 'ППО', sensor: 'radar',
      vs: ['Ракети', 'Реактивні Герані'], // shown in the shop: what it is good against
      desc: 'Найпотужніший. Збиває крилаті ракети й реактивні Герані на всю карту. Поршневих шахедів і FPV не чіпає — ракети надто дорогі.',
      ttx: ['Ракета PAC-3 MSE', 'Дальність 35+ км (у грі 14 км)', 'Висота до 24 км', 'Швидкість 5 Махів', 'Пускова M903: до 12 ракет', 'Радар AN/MPQ-65'],
      cost: 30000, range: 14000, minAlt: 20, salvo: 8, reload: 60, turnRate: 0.8, launchSize: 1.5, radar: true,
      targets: ['missile', 'jet'], reaction: 9, jamChance: 0.01, jamTime: 20, spare: 8, breakChance: 0.002, repairTime: 120,
      missile: { accel: 600, maxSpeed: 1700, navGain: 5, maxG: 60, life: 22, fuse: 5, damage: 30, size: 1.6, failChance: 0.04 },
    },
    ewGnss: {
      kind: 'ew', name: 'РЕБ: подавлення навігації', short: 'GNSS', model: 'ewStation', group: 'РЕБ', sensor: 'none',
      vs: ['Шахеди'], // shown in the shop: what it is good against
      desc: 'Глушить і підміняє GPS. Шахеди без захисту збиваються з курсу. Шахеди з CRPA — значно менше.',
      ttx: ['Діапазони GPS/ГЛОНАСС/Galileo L1–L5', 'Глушіння + спуфінг', 'Радіус 2,5 км', 'Не діє на інерціальну навігацію ракет'],
      cost: 3200, range: 2500, jam: 'gnss', color: '#b48cff',
    },
    ewMesh: {
      kind: 'ew', name: 'РЕБ: подавлення mesh-зв’язку', short: 'MESH', model: 'ewStation', group: 'РЕБ', sensor: 'none',
      vs: ['Шахеди з mesh-зв’язком'], // shown in the shop: what it is good against
      desc: 'Рве mesh-мережу між шахедами й оператором. Без неї вони вразливі до глушіння GPS.',
      ttx: ['Діапазони LTE/mesh-модемів', 'Радіус 3,5 км', 'Без зв’язку оператор не перенацілить шахед'],
      cost: 4500, range: 3500, jam: 'mesh', color: '#5ad1c8',
    },
    ewFpv: {
      kind: 'ew', name: 'РЕБ: антидронний купол', short: 'FPV', model: 'ewStation', group: 'РЕБ', sensor: 'none',
      vs: ['FPV'], // shown in the shop: what it is good against
      desc: 'Глушить канали керування і відео FPV-дронів: вони втрачають зв’язок і падають. На оптоволоконні FPV не діє.',
      ttx: ['Діапазони 0,7–6 ГГц (керування і відео FPV)', 'Радіус 1,2 км', 'Не діє на FPV з оптоволокном'],
      cost: 1600, range: 1200, jam: 'rf', color: '#ff9f43',
    },
  },

  // cls: drone (piston, prop) | jet (jet-powered drone) | missile (cruise missile) | fpv (short-range attack quad)
  // spot: m within which the drone notices an AD unit on its way and goes for it instead (drones.js)
  // nav: gnss (jammable, CRPA helps) | ins (inertial, ignores EW) | rf (radio-controlled, EW cuts the link) | fiber (optical fibre, EW-proof)
  drones: {
    shahed: { cls: 'drone', name: 'Герань-2 (Шахед-136)', short: 'Г-2', speed: 52, hp: 4, altitude: 140, diveDist: 600, blastRadius: 30, blastDamage: 260, radius: 2.6, turnRate: 0.5, reward: 60, nav: 'gnss', max: 80, trainShare: 0.25, spot: 700 }, // trainShare: launched at a moving train when one is about
    geran4: { cls: 'jet', name: 'Герань-4 (реактивна)', short: 'Г-4', speed: 105, hp: 4, altitude: 300, diveDist: 800, blastRadius: 32, blastDamage: 300, radius: 2.4, turnRate: 0.45, reward: 140, nav: 'gnss', max: 40, spot: 1200 },
    geran5: { cls: 'jet', name: 'Герань-5 (реактивна)', short: 'Г-5', speed: 165, hp: 5, altitude: 500, diveDist: 1000, blastRadius: 40, blastDamage: 420, radius: 2.8, turnRate: 0.4, reward: 220, nav: 'gnss', max: 30 },
    banderol: { cls: 'missile', name: 'Бандероль (мала крилата ракета)', short: 'БНД', speed: 190, hp: 4, altitude: 70, diveDist: 400, blastRadius: 35, blastDamage: 380, radius: 1.6, turnRate: 0.8, reward: 160, nav: 'ins', max: 30 },
    missile: { cls: 'missile', name: 'Крилата ракета Х-101', short: 'Х-101', speed: 230, hp: 6, altitude: 60, diveDist: 400, blastRadius: 55, blastDamage: 700, radius: 2, turnRate: 0.9, reward: 200, nav: 'ins', max: 30 },
    fpv: { cls: 'fpv', name: 'FPV-дрон', short: 'FPV', speed: 38, hp: 1, altitude: 35, diveDist: 120, blastRadius: 9, blastDamage: 60, radius: 0.9, turnRate: 2.5, reward: 25, nav: 'rf', max: 40, range: 2200, prey: ['ped', 'car'], spot: 400 },
    fpvFiber: { cls: 'fpv', name: 'FPV на оптоволокні', short: 'FPV-ОВ', speed: 30, hp: 1, altitude: 25, diveDist: 100, blastRadius: 9, blastDamage: 60, radius: 0.9, turnRate: 2.5, reward: 35, nav: 'fiber', max: 30, range: 1600, prey: ['ped', 'car'] },
    // small fixed-wing kamikaze flown over radio: hunts AD crews and vehicles; small and low, so anti-FPV weapons take it
    molniya: { cls: 'fpv', name: 'Молнія (ударний БпЛА-літак)', short: 'МЛН', speed: 30, hp: 2, altitude: 90, diveDist: 250, blastRadius: 12, blastDamage: 120, radius: 1.4, turnRate: 1.2, reward: 60, nav: 'rf', max: 30, range: 2500, prey: ['unit', 'car'], spot: 600, sound: 'molniya' },
  },

  // navigation under jamming
  jamming: {
    driftSpeed: 7, // m/s of position error growth for an unprotected drone
    crpaDriftSpeed: 1.5, // with an anti-jam antenna ("Kometa"-like)
    insDriftSpeed: 0.6, // cruise missiles: inertial + terrain matching
    operatorRetarget: 0.45, // chance a mesh-linked drone is redirected onto a nearby AD unit
  },

  /** Automatic attacks get bigger and smarter every wave. */
  autoAttack(n) {
    const dir = (n * 47 + 20) % 360; // a different approach every wave
    return {
      shahed: 3 + Math.round(n * 2.5),
      geran4: Math.max(0, Math.round((n - 2) * 0.8)),
      geran5: Math.max(0, Math.round((n - 4) * 0.6)),
      banderol: Math.max(0, Math.round((n - 3) * 0.5)),
      missile: Math.max(0, n - 2),
      fpv: Math.max(0, (n - 1) * 2),
      fpvFiber: Math.max(0, n - 3),
      molniya: Math.max(0, Math.round((n - 2) * 0.7)),
      altitude: [140, 90, 300, 60, 600][n % 5],
      direction: dir,
      spread: 40 + Math.min(80, n * 6),
      interval: Math.max(0.6, 2.2 - n * 0.12),
      meshShare: Math.min(0.6, Math.max(0, (n - 2) * 0.1)),
      crpaShare: Math.min(0.5, Math.max(0, (n - 3) * 0.08)),
      transitShare: Math.min(0.3, n * 0.04),
      targets: [],
    };
  },
};
