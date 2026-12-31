// Invented names of mountains. They only sound like the local ones: nobody
// will find these summits on a map.

import type { LandId } from './lands.ts';
import { mix } from './math.ts';

type Name = [uk: string, en: string];

const POOLS: Record<LandId, Name[]> = {
  karpaty: [
    ['Вовчий Лікоть', 'Wolf’s Elbow'], ['Бабина Тайстра', 'Granny’s Satchel'], ['Дідова Крисаня', 'Grandpa’s Hat'], ['Марусин Поділ', 'Marusia’s Hem'],
    ['Кривий Черпак', 'Crooked Ladle'], ['Мала Бриндзулька', 'Little Bryndzulka'], ['Велика Бриндзулька', 'Big Bryndzulka'], ['Сіряк', 'Siriak'],
    ['Засніжена Файка', 'Snowy Pipe'], ['Чорний Кухоль', 'Black Mug'], ['Ведмежий Обід', 'Bear’s Lunch'], ['Ґаздова Лавка', 'Farmer’s Bench'],
    ['Стрімка Вереміївка', 'Steep Veremiivka'], ['Бануш', 'Banush'], ['Мольфарів Каптур', 'Molfar’s Hood'], ['Перекинутий Кошіль', 'Upturned Basket'],
    ['Зозулин Поріг', 'Cuckoo’s Doorstep'], ['Довгий Кептар', 'Long Keptar'], ['Вівсяний Верх', 'Oat Top'], ['Лисячий Припічок', 'Fox’s Hearth'],
    ['Горбата Царинка', 'Humpback Tsarynka'], ['Кумова Помста', 'Godfather’s Revenge'], ['Сонна Полонинка', 'Sleepy Polonynka'], ['Барткова Сокира', 'Bartko’s Axe'],
  ],
  japan: [
    ['Фукуро-но-мімі', 'Fukuro-no-mimi'], ['Сіро-Танукі', 'Shiro-Tanuki'], ['Юкі-Дарума', 'Yuki-Daruma'], ['Неко-но-соба', 'Neko-no-soba'],
    ['Котацу-даке', 'Kotatsu-dake'], ['Кіцуне-дзама', 'Kitsune-zama'], ['Момо-Вата', 'Momo-Wata'], ['Оні-но-хідза', 'Oni-no-hiza'],
    ['Моті-яма Мала', 'Lesser Mochi-yama'], ['Коме-букуро', 'Kome-bukuro'], ['Сансьо-ґава', 'Sansho-gawa'], ['Усаґі-но-сенака', 'Usagi-no-senaka'],
    ['Тенґу-но-ґета', 'Tengu-no-geta'], ['Каса-Ябуре', 'Kasa-Yabure'], ['Дайфуку', 'Daifuku'], ['Сіракаба-но-мікадо', 'Shirakaba-no-mikado'],
  ],
  alps: [
    ['Дан-дю-Шамуа-Сонне', 'Dent du Chamois Sonné'], ['Ґрос Лефель', 'Gross Löffel'], ['Ґрос Ґабель', 'Gross Gabel'], ['Ле-Гран-Фондю', 'Le Grand Fondu'],
    ['Пунта-Бабалуччо', 'Punta Babaluccio'], ['Шніттлаухшпітце', 'Schnittlauchspitze'], ['Еґюїй-де-ла-Тант', 'Aiguille de la Tante'], ['Чіма Кальцино', 'Cima Calzino'],
    ['Ле Же-Сюї-Перджю', 'Le Je-Suis-Perdu'], ['Каффеклопф', 'Kaffeeklopf'], ['Колле Маласкарпа', 'Colle Malascarpa'], ['Муркштайн', 'Murkstein'],
    ['Пті-Мофлон', 'Petit Mouflon-qui-Dort'], ['Тойфельсзокке', 'Teufelssocke'], ['Монте Ґратуджа', 'Monte Grattugia'], ['Дан-де-ла-Бріош', 'Dent de la Brioche'],
  ],
  alaska: [
    ['Загублена Рукавиця', 'Lost Mitten'], ['Північний Чайник', 'North Kettle'], ['Гора Другої Спроби', 'Second Try Mountain'], ['Лосеві Роги', 'Moose Rack'],
    ['Сніданок Ґрізлі', 'Grizzly Breakfast'], ['Холодна Бляшанка', 'Cold Tin Can'], ['Пік Без Пошти', 'No Mail Peak'], ['Туман Капітана Дейва', 'Captain Dave’s Fog'],
    ['Кривий Пропелер', 'Bent Propeller'], ['Лососева Спина', 'Salmonback'], ['Гострий Норд', 'Sharp North'], ['Стара Сковорідка', 'Old Skillet'],
    ['Морський Вусань', 'Whiskered Seal'], ['Дванадцята Чашка Кави', 'Twelfth Coffee'], ['Нічий Замет', 'Nobody’s Drift'], ['Остання Консерва', 'Last Can of Beans'],
  ],
};

export function hillName(land: LandId, seed: number): { uk: string; en: string } {
  const pool = POOLS[land];
  const [uk, en] = pool[mix(seed, 5) % pool.length]!;
  return { uk, en };
}
