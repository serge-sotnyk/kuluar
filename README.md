# Kuluar

*[Українською](README.uk.md)*

A ski race down a wild mountain without a piste. Four skiers, one mountain that nobody has seen before, and thirty
seconds to look at it from below.

Play: <https://serge-sotnyk.github.io/kuluar/>

## Run it

```
npm install
npm run dev      # http://localhost:5173/kuluar/
npm test         # physics, mountains, rivals
npm run build    # the site, into dist/
```

Every push to `main` publishes the site and builds an APK for Android TV, phones and tablets: open the last run of the
[Android workflow](https://github.com/serge-sotnyk/kuluar/actions/workflows/android.yml) and take `kuluar.apk` from its
artifacts. Install it with `adb install -r kuluar.apk` or from a USB stick. The key it is signed with is public on
purpose: it only lets a newer APK install over an older one.
