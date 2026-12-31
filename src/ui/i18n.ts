// Every word of the game, in Ukrainian and in English.

import type { PictureSetting } from '../view/quality.ts';

export type Language = 'uk' | 'en';
export type LanguageSetting = 'auto' | Language;

export interface Strings {
  title: string;
  tagline: string;
  metre: string;
  go: string;
  again: string;
  menu: string;
  mountain: (n: number | string) => string;
  raising: string;
  picture: string;
  pictures: Record<PictureSetting, string>;
  sound: string;
  fps: string;
  on: string;
  off: string;
  brake: string;
  jump: string;
  kmh: string;
  seconds: string;
  time: string;
  controls: Record<'keys' | 'touch' | 'remote', string>;
  noWebgl: string;
  lostWebgl: string;
  pace: (fps: string, late: string, worst: string) => string;
}

const uk: Strings = {
  title: 'Кулуар',
  tagline: 'Гонка на лижах дикою горою',
  metre: 'м',
  go: 'Поїхали',
  again: 'Ще раз',
  menu: 'Меню',
  mountain: (n) => `Гора ${n}`,
  raising: 'Насипаю гору…',
  picture: 'Картинка',
  pictures: { auto: 'сама', full: 'повна', simple: 'проста', plain: 'найпростіша' },
  sound: 'Звук',
  fps: 'Частота кадрів',
  on: 'так',
  off: 'ні',
  brake: 'Гальмо',
  jump: 'Стрибок',
  kmh: 'км/год',
  seconds: 'с',
  time: 'Час',
  controls: {
    keys: '← → або мишка: дуги. ↓ або права кнопка: гальмо. Пробіл або ліва кнопка: стрибок.',
    touch: 'Веди пальцем вліво й вправо. Гальмо і стрибок під великими пальцями.',
    remote: '← → дуги, ↓ гальмо, OK стрибок.',
  },
  noWebgl: 'Грі потрібен WebGL, а цей браузер його не дає. Онови браузер або ввімкни апаратне прискорення.',
  lostWebgl: 'Відеочип забрав картинку. Чекаю, поки поверне…',
  pace: (fps, late, worst) => `Кадрів за секунду ${fps}, запізнілих ${late}%, найдовший ${worst} мс`,
};

const en: Strings = {
  title: 'Kuluar',
  tagline: 'A ski race down a wild mountain',
  metre: 'm',
  go: 'Go',
  again: 'Again',
  menu: 'Menu',
  mountain: (n) => `Mountain ${n}`,
  raising: 'Raising a mountain…',
  picture: 'Picture',
  pictures: { auto: 'by itself', full: 'full', simple: 'simple', plain: 'simplest' },
  sound: 'Sound',
  fps: 'Frame rate',
  on: 'on',
  off: 'off',
  brake: 'Brake',
  jump: 'Jump',
  kmh: 'km/h',
  seconds: 's',
  time: 'Time',
  controls: {
    keys: '← → or the mouse to turn. ↓ or the right button to brake. Space or the left button to jump.',
    touch: 'Slide a finger left and right. Brake and jump are under your thumbs.',
    remote: '← → to turn, ↓ to brake, OK to jump.',
  },
  noWebgl: 'The game needs WebGL, and this browser does not offer it. Update the browser or turn on hardware acceleration.',
  lostWebgl: 'The graphics chip has taken the picture away. Waiting for it to come back…',
  pace: (fps, late, worst) => `Frames a second ${fps}, late ${late}%, the longest ${worst} ms`,
};

export const STRINGS: Record<Language, Strings> = { uk, en };

export const pickLanguage = (s: LanguageSetting): Language => (s !== 'auto' ? s : /^(uk|ru|be)\b/i.test(navigator.language) ? 'uk' : 'en');

/** 47.5 → "47,5" in Ukrainian, "47.5" in English; a true minus. */
export const number = (x: number, digits: number, l: Language): string => {
  const s = x.toFixed(digits).replace('-', '−');
  return l === 'uk' ? s.replace('.', ',') : s;
};
