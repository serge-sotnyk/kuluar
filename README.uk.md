# Кулуар

*[In English](README.md)*

Гонка на лижах дикою горою без траси. Четверо лижників, гора, якої ніхто ще не бачив, і пів хвилини, щоб роздивитися її
знизу.

Грати: <https://serge-sotnyk.github.io/kuluar/>

## Як запустити

```
npm install
npm run dev      # http://localhost:5173/kuluar/
npm test         # фізика, гори, суперники
npm run build    # сайт у dist/
```

Кожен push у `main` публікує сайт і збирає APK для Android TV, телефонів і планшетів: відкрий останній запуск
[Android](https://github.com/serge-sotnyk/kuluar/actions/workflows/android.yml) і візьми `kuluar.apk` з артефактів.
Постав його командою `adb install -r kuluar.apk` або з флешки. Ключ підпису відкритий навмисно: він лише дає новому APK
стати поверх старого.
