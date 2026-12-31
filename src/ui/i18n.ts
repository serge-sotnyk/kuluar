// Every word of the game, in Ukrainian and in English.

import type { LandId } from '../core/lands.ts';
import type { LevelId } from '../core/levels.ts';
import type { PassType } from '../core/plan.ts';
import type { RivalId } from '../core/rivals.ts';
import type { DrillId } from '../game/drills.ts';
import type { RemarkId } from '../game/remarks.ts';
import type { PictureSetting } from '../view/quality.ts';

export type Language = 'uk' | 'en';
export type LanguageSetting = 'auto' | Language;

const uk = {
  title: 'Кулуар',
  tagline: 'Гонка дикою горою, якої ніхто ще не бачив',
  metre: 'м',
  kmh: 'км/год',
  seconds: 'с',

  race: 'Гонка',
  raceNote: 'одна гора, троє друзів',
  cup: 'Кубок',
  cupNote: 'три гори, по дві спроби',
  cupGoOn: 'Далі кубок',
  cupGoOnNote: (hill: number, attempt: number): string => `гора ${hill} з 3, спроба ${attempt}`,
  day: 'Гора дня',
  dayNote: (date: string, land: string): string => `${date}, ${land}`,
  drills: 'Вправи',
  drillsNote: 'дві хвилини на розігрів',
  land: 'Край',
  lands: { karpaty: 'Карпати', japan: 'Японія', alps: 'Альпи', alaska: 'Аляска' } as Record<LandId, string>,
  landNotes: {
    karpaty: 'Найлегший край: ліс, низькі скелі, рідкі хребти.',
    japan: 'Середній: глибокий сніг, їде повільніше й прощає приземлення.',
    alps: 'Важкий: високі скелі, вузькі кулуари, багато льоду.',
    alaska: 'Найшвидший: крутий схил і хребти між усіма смугами.',
  } as Record<LandId, string>,
  level: 'Рівень',
  levels: { 0: 'Легко', 1: 'Звично', 2: 'Круто' } as Record<LevelId, string>,
  levelNotes: {
    0: 'Ноги міцні, 5 прапорців, «Гальмуй!» біля кожної скелі.',
    1: 'Три прапорці, «Гальмуй!» лише біля позначених скель.',
    2: 'Два прапорці, без підказок, суперники сильніші.',
  } as Record<LevelId, string>,

  settings: 'Налаштування',
  language: 'Мова',
  sounds: 'Звуки',
  music: 'Музика',
  muted: { all: 'Музика і звуки', effects: 'Лише звуки', none: 'Без звуку' },
  picture: 'Картинка',
  pictures: { auto: 'сама', full: 'повна', simple: 'проста', plain: 'найпростіша' } as Record<PictureSetting, string>,
  fps: 'Частота кадрів',
  on: 'показати',
  off: 'сховати',
  pace: (fps: string, late: string, worst: string): string => `Останній спуск: ${fps} кадрів за секунду, запізнілих ${late}%, найдовший ${worst} мс`,
  fullscreen: 'На весь екран',
  install: 'Встановити гру',
  update: 'Оновити гру',
  back: 'Назад',

  raising: 'Насипаю гору…',
  climbing: 'Друзі ще підіймаються нагору…',
  noWebgl: 'Грі потрібен WebGL, а цей браузер його не дає. Онови браузер або ввімкни апаратне прискорення в його налаштуваннях.',
  lostWebgl: 'Відеочип забрав картинку. Чекаю, поки поверне…',

  mirror: 'Ти дивишся знизу, тож усе дзеркально: що тут праворуч, у спуску буде ліворуч.',
  signs: 'Число в колі: найбільша швидкість, з якою ще приземлишся.',
  flagsLeft: (n: number): string => (n === 0 ? 'Прапорців більше немає' : `Лишилося прапорців: ${n}`),
  flagsNote: 'Знак і відстань у спуску видно лише над прапорцями. Решту запам’ятай.',
  noFlags: 'Прапорці скінчилися. Забери якийсь.',
  passes: { cliff: 'скеля', chute: 'кулуар', wood: 'ліс', open: 'обхід' } as Record<PassType, string>,
  go: 'Поїхали',
  newHill: 'Нова гора',
  menu: 'Меню',
  attempt: (n: number): string => `Спроба ${n} з 2`,
  hillOf: (n: number): string => `Гора ${n} з 3`,
  best: (t: string): string => `Твій рекорд тут ${t}`,
  scouting: { keys: 'Стрілки ходять проходами, Enter ставить прапорець.', mouse: 'Натисни на прохід, щоб поставити прапорець.', touch: 'Торкнися проходу, щоб поставити прапорець.', remote: 'Стрілки ходять проходами, OK ставить прапорець.' },
  steering: {
    keys: '← → дуги   ↓ гальмо   пробіл стрибок',
    mouse: 'Мишка вбік: дуги. Ліва кнопка: стрибок. Права: гальмо',
    touch: 'Веди пальцем убік: дуги',
    remote: '← → дуги   ↓ гальмо   OK стрибок',
  },

  start: 'Руш!',
  brake: 'Гальмо',
  jump: 'Стрибок',
  brakeNow: 'Гальмуй!',
  wall: 'Тут прірва!',
  bandPlace: (n: number): string => `${n}-й`,
  clean: 'Чисто!',
  saved: 'Врятували ноги!',
  turned: 'Провернуло',
  tooHard: 'Зашвидко!',
  tree: 'Смерека!',
  trees: { karpaty: 'Смерека!', japan: 'Береза!', alps: 'Модрина!', alaska: 'Ялина!' } as Record<LandId, string>,
  stone: 'Камінь!',
  rock: 'Скеля!',
  skiOff: 'Лижа втекла!',
  skiOn: 'Лижа знову твоя',

  paused: 'Перерва',
  goOn: 'Їдьмо далі',
  again: 'Ще раз',
  leave: 'У меню',

  places: ['Перемога!', 'Друге місце', 'Третє місце', 'Четверте місце'],
  you: 'Ти',
  ghost: 'Твій привид',
  record: 'Новий рекорд гори',
  falls: (n: number): string => (n === 0 ? 'без падінь' : n === 1 ? '1 падіння' : `${n} падінь`),
  secondTry: 'Друга спроба',
  nextHill: 'Наступна гора',
  cupResults: 'Підсумки кубка',
  cupPlaces: ['Кубок твій!', 'Кубок: друге місце', 'Кубок: третє місце', 'Кубок: четверте місце'],
  cupCounts: 'На кожній горі рахується краща спроба.',
  sum: 'Разом',
  newCup: 'Новий кубок',

  drillAsk: 'Спершу дві хвилини вправ?',
  drillAskNote: 'Дуги, перша скеля, політ і план. Їх завжди можна знайти в меню.',
  drillYes: 'Покажи',
  drillNo: 'Одразу на гору',
  drillNames: { arcs: 'Дуги й гальмо', cliff: 'Перша скеля', flight: 'Політ', plan: 'План' } as Record<DrillId, string>,
  drillTexts: {
    arcs: ['Проїдь повз три прапорці. Легкий натиск веде чисту дугу, повний зриває лижі й гальмує.', 'А тепер гальмо: до 40 км/год біля останнього прапорця.'],
    cliff: ['Знак показує найбільшу швидкість, з якою ще приземлишся. Гальмуй метрів за п’ятдесят до нього.'],
    flight: ['З краю з’їжджай прямо. У польоті ← → вирівнюють лижі, а стрибок перед самим дотиком згинає коліна.'],
    plan: ['Найближчий прохід веде до високої скелі, а хребет не дасть перейти. Знайди легший шлях і познач його.'],
  } as Record<DrillId, string[]>,
  drillGood: ['Вийшло!', 'Отак!', 'Гарно!'],
  drillBad: 'Майже',
  drillTips: {
    arcs: 'Прапорець можна проїхати з будь-якого боку, але поруч.',
    cliff: 'Почни гальмувати раніше: зі швидкості 80 треба метрів п’ятдесят.',
    flight: 'Перед краєм відпусти кермо, а над самим снігом натисни стрибок.',
    plan: 'Подивись, куди веде кожен бік хребта.',
  } as Record<DrillId, string>,
  drillNext: 'Далі',
  drillDone: 'Оце й усе. Тепер на справжню гору!',
  toRace: 'На гору',

  rivals: { yurko: 'Юрко', ksenia: 'Ксеня', dzvinka: 'Дзвінка', ostap: 'Остап', solomia: 'Соломія', mykhas: 'Дід Михась' } as Record<RivalId, string>,
  remarks: {
    yurkoFell: ['Я не падав, я перевіряв глибину снігу.', 'Сніг добрий. Особливо за коміром.', 'Коротший шлях! Просто дуже вертикальний.'],
    yurkoWon: ['Бачили? Бачили?! Я сам не бачив, я заплющив очі.'],
    kseniaWon: ['Тихіше їдеш, раніше чай п’єш.'],
    kseniaSteady: ['Жодного падіння. Просто щоб ви знали.'],
    dzvinkaWon: ['Я на цю гору ще вчора дивилася.', 'Найближчий прохід майже ніколи не найшвидший.'],
    dzvinkaLost: ['Гарно. Наступного разу я подивлюся на гору двічі.', 'То ти теж бачиш той обхід…'],
    ostapFell: ['Скеля була вища, ніж здавалася. Мені сподобалося.'],
    ostapStood: ['Чули, як тихо в польоті?'],
    solomiaWood: ['У лісі тихо, і нікого. Крім Юрка, він там лежить.', 'Дерева самі розступаються, якщо не гальмувати.'],
    mykhasAhead: ['Я тут іще без лиж ходив, дитино.', 'Поспіх то для молодих.'],
    mykhasLast: ['Зате я краєвид роздивився.'],
    meClean: ['Жодного падіння! Навіть нецікаво.'],
    meLostSki: ['Твоя лижа їхала краще за нас усіх.', 'Лижу треба було записати п’ятою.'],
    meMany: ['Сьогодні жоден замет не лишився без обіймів.', 'Якби місця давали за сніг у кишенях, перемога була б твоя.'],
    close: ['Ще б трохи… Аж дух забило!', 'Це ж на одну смерекову шишку!'],
  } as Record<RemarkId, string[]>,
};

export type Strings = typeof uk;

const en: Strings = {
  title: 'Kuluar',
  tagline: 'A race down a wild mountain that nobody has seen before',
  metre: 'm',
  kmh: 'km/h',
  seconds: 's',

  race: 'Race',
  raceNote: 'one mountain, three friends',
  cup: 'Cup',
  cupNote: 'three mountains, two attempts each',
  cupGoOn: 'Go on with the cup',
  cupGoOnNote: (hill, attempt) => `mountain ${hill} of 3, attempt ${attempt}`,
  day: 'Mountain of the day',
  dayNote: (date, land) => `${date}, ${land}`,
  drills: 'Exercises',
  drillsNote: 'two minutes to warm up',
  land: 'Land',
  lands: { karpaty: 'Carpathians', japan: 'Japan', alps: 'Alps', alaska: 'Alaska' },
  landNotes: {
    karpaty: 'The easiest: forest, low cliffs, few ridges.',
    japan: 'Medium: deep snow, slower, and it forgives a landing.',
    alps: 'Hard: high cliffs, narrow couloirs, a lot of ice.',
    alaska: 'The fastest: a steep slope, ridges between all the bands.',
  },
  level: 'Level',
  levels: { 0: 'Easy', 1: 'Usual', 2: 'Hard' },
  levelNotes: {
    0: 'Strong legs, 5 flags, “Brake!” at every cliff.',
    1: 'Three flags, “Brake!” only at the flagged cliffs.',
    2: 'Two flags, no hints, stronger rivals.',
  },

  settings: 'Settings',
  language: 'Language',
  sounds: 'Sounds',
  music: 'Music',
  muted: { all: 'Music and sounds', effects: 'Sounds only', none: 'No sound' },
  picture: 'Picture',
  pictures: { auto: 'auto', full: 'full', simple: 'simple', plain: 'plain' },
  fps: 'Frame rate',
  on: 'show',
  off: 'hide',
  pace: (fps, late, worst) => `The last descent: ${fps} frames a second, ${late}% late, the longest ${worst} ms`,
  fullscreen: 'Full screen',
  install: 'Install the game',
  update: 'Update the game',
  back: 'Back',

  raising: 'Raising a mountain…',
  climbing: 'Your friends are still climbing up…',
  noWebgl: 'The game needs WebGL, and this browser does not offer it. Update the browser, or turn on hardware acceleration in its settings.',
  lostWebgl: 'The graphics chip has taken the picture away. Waiting for it to come back…',

  mirror: 'You are looking from below, so everything is mirrored: what is on the right here will be on the left on the way down.',
  signs: 'The number in a circle: the fastest speed that still lands.',
  flagsLeft: (n) => (n === 0 ? 'No flags left' : `Flags left: ${n}`),
  flagsNote: 'On the way down only the flagged places show their sign and distance. Remember the rest.',
  noFlags: 'No flags left. Take one back.',
  passes: { cliff: 'cliff', chute: 'couloir', wood: 'forest', open: 'way round' },
  go: 'Go',
  newHill: 'New mountain',
  menu: 'Menu',
  attempt: (n) => `Attempt ${n} of 2`,
  hillOf: (n) => `Mountain ${n} of 3`,
  best: (t) => `Your best here ${t}`,
  scouting: { keys: 'Arrows walk along the passes, Enter sets a flag.', mouse: 'Click a pass to set a flag.', touch: 'Tap a pass to set a flag.', remote: 'Arrows walk along the passes, OK sets a flag.' },
  steering: {
    keys: '← → turn   ↓ brake   space jump',
    mouse: 'Move the mouse to turn. Left button: jump. Right: brake',
    touch: 'Slide a finger sideways to turn',
    remote: '← → turn   ↓ brake   OK jump',
  },

  start: 'Go!',
  brake: 'Brake',
  jump: 'Jump',
  brakeNow: 'Brake!',
  wall: 'Sheer drop!',
  bandPlace: (n) => ['1st', '2nd', '3rd', '4th'][n - 1] ?? String(n),
  clean: 'Clean!',
  saved: 'Saved by the legs!',
  turned: 'Spun around',
  tooHard: 'Too fast!',
  tree: 'A tree!',
  trees: { karpaty: 'A spruce!', japan: 'A birch!', alps: 'A larch!', alaska: 'A spruce!' },
  stone: 'A stone!',
  rock: 'Rock!',
  skiOff: 'A ski ran away!',
  skiOn: 'Got the ski back',

  paused: 'A break',
  goOn: 'Ride on',
  again: 'Again',
  leave: 'To the menu',

  places: ['Victory!', 'Second place', 'Third place', 'Fourth place'],
  you: 'You',
  ghost: 'Your ghost',
  record: 'Your best on this mountain',
  falls: (n) => (n === 0 ? 'no falls' : n === 1 ? '1 fall' : `${n} falls`),
  secondTry: 'Second attempt',
  nextHill: 'Next mountain',
  cupResults: 'The cup so far',
  cupPlaces: ['The cup is yours!', 'The cup: second place', 'The cup: third place', 'The cup: fourth place'],
  cupCounts: 'The better attempt on each mountain counts.',
  sum: 'Total',
  newCup: 'New cup',

  drillAsk: 'Two minutes of exercises first?',
  drillAskNote: 'Turns, the first cliff, a flight and a plan. You can always find them in the menu.',
  drillYes: 'Show me',
  drillNo: 'Straight to the mountain',
  drillNames: { arcs: 'Turns and the brake', cliff: 'The first cliff', flight: 'A flight', plan: 'A plan' },
  drillTexts: {
    arcs: ['Ride past the three flags. A light press makes a clean arc, a full one skids and slows down.', 'Now the brake: down to 40 km/h at the last flag.'],
    cliff: ['The sign shows the fastest speed that still lands. Brake some fifty metres before it.'],
    flight: ['Go over the edge straight. In the air ← → line up the skis, and a jump right before the touch bends the knees.'],
    plan: ['The nearest pass leads to a high cliff, and the ridge will not let you cross. Find an easier way and flag it.'],
  },
  drillGood: ['Well done!', 'That’s it!', 'Nice!'],
  drillBad: 'Almost',
  drillTips: {
    arcs: 'Pass a flag on either side, but close to it.',
    cliff: 'Brake earlier: from 80 km/h it takes some fifty metres.',
    flight: 'Let go of the steering before the edge, and press jump just above the snow.',
    plan: 'See where each side of the ridge leads.',
  },
  drillNext: 'Next',
  drillDone: 'That is all. Now to a real mountain!',
  toRace: 'To the mountain',

  rivals: { yurko: 'Yurko', ksenia: 'Ksenia', dzvinka: 'Dzvinka', ostap: 'Ostap', solomia: 'Solomiia', mykhas: 'Old Mykhas' },
  remarks: {
    yurkoFell: ['I did not fall. I was checking how deep the snow is.', 'Good snow. Especially down the collar.', 'It was a shorter way! Just a very vertical one.'],
    yurkoWon: ['Did you see that? Did you?! I did not, my eyes were shut.'],
    kseniaWon: ['Slow down, and you are the first to have tea.'],
    kseniaSteady: ['Not a single fall. Just so you know.'],
    dzvinkaWon: ['I was looking at this mountain yesterday already.', 'The nearest pass is hardly ever the fastest one.'],
    dzvinkaLost: ['Nicely done. Next time I will look at the mountain twice.', 'So you see that way round too…'],
    ostapFell: ['The cliff was higher than it looked. I liked it.'],
    ostapStood: ['Did you hear how quiet it is up in the air?'],
    solomiaWood: ['It is quiet in the forest, and nobody is there. Except Yurko, he is lying down.', 'Trees step aside by themselves if you do not brake.'],
    mykhasAhead: ['I walked here before I had skis, child.', 'Hurry is for the young.'],
    mykhasLast: ['But I have seen the view.'],
    meClean: ['Not a single fall! Almost boring.'],
    meLostSki: ['Your ski rode better than any of us.', 'That ski should have been the fifth racer.'],
    meMany: ['You have hugged every snowdrift today.', 'If they gave places for snow in the pockets, you would have won.'],
    close: ['So close… I forgot to breathe.', 'That was one spruce cone apart!'],
  },
};

export const STRINGS: Record<Language, Strings> = { uk, en };

export const pickLanguage = (s: LanguageSetting): Language => (s !== 'auto' ? s : /^(uk|ru|be)\b/i.test(navigator.language) ? 'uk' : 'en');

/** 47.5 → "47,5" in Ukrainian, "47.5" in English; a true minus. */
export const number = (x: number, digits: number, l: Language): string => {
  const s = x.toFixed(digits).replace('-', '−');
  return l === 'uk' ? s.replace('.', ',') : s;
};
/** 62.3 → "1:02,3". */
export const clock = (t: number, l: Language): string => {
  const tenths = Math.round(t * 10);
  const m = Math.floor(tenths / 600);
  const s = (tenths - m * 600) / 10;
  return m ? `${m}:${s < 10 ? '0' : ''}${number(s, 1, l)}` : number(s, 1, l);
};
