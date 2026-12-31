# Kuluar

*[Українською](README.uk.md)*

A ski race down a wild mountain without a piste. Four friends start together, and everybody finds a line of their own:
over a cliff, through a couloir, between the trees or the long way round. Before the start you look at the mountain from
below for as long as you like and set a few flags. On the way down an edge cannot be seen from above, so what you did not
flag you have to remember.

Play: <https://serge-sotnyk.github.io/kuluar/>

![A descent in the Carpathians](docs/screenshots/en/ride.png)

| The mountain before the start | The lines after the finish |
|---|---|
| ![Passes with their speed limits](docs/screenshots/en/scout.png) | ![Four lines on the mountain](docs/screenshots/en/result.png) |

## The game

- **The sign beside a cliff** is the fastest speed that still lands. Brake some fifty metres before the edge.
- **In the air** ← → line up the skis. Skis that stand straight and knees bent right before the touch save a landing that
  was too fast.
- **The nearest pass** is hardly ever the fastest way. The mountains are drawn so that a thought-out line wins.
- **Race**: one mountain. **Cup**: three mountains, two attempts on each, the better one counts. **Mountain of the day**:
  the same for everybody. **Exercises**: two minutes for the first time.
- Four lands: the Carpathians, Japan, the Alps and Alaska. Three levels. Six friends who all ride in their own way.
- `?seed=29&land=alps&level=2` in the address opens that very mountain: send it to a friend.

|  | Turn | Brake | Jump, bend the knees |  |
|---|---|---|---|---|
| Keyboard | ← → | ↓ | Space or ↑ | R again, Esc menu, M sound |
| Mouse | move it aside | right button | left button | |
| Phone | slide a finger | the left pad | the right pad | upright or on its side |
| TV remote | ← → | ↓ | OK | Back: menu |

No accounts, ads or tracking, and no requests to other servers. After the first visit it works without a network.

## On a TV or a phone

- In a browser: open the site and install it from the menu of the browser, or from the game's settings.
- As an app for Android TV, phones and tablets: open the last run of the
  [Android workflow](https://github.com/serge-sotnyk/kuluar/actions/workflows/android.yml), take `kuluar.apk` from its
  artifacts, and install it with `adb install -r kuluar.apk` or from a USB stick. The key it is signed with is public on
  purpose: it only lets a newer APK install over an older one.
- If the picture is not smooth, choose a simpler one in the settings. `?fps=1`, or a line in the settings, shows the
  frame rate and the slowest frame.

## For developers

TypeScript, Vite and plain WebGL, without runtime dependencies. Node 22.

```
npm install
npm run dev          # http://localhost:5173/kuluar/
npm test             # physics, 200 mountains of every land, rivals, the cup, the music
npm run build        # types and the site, into dist/
npm run e2e          # plays a race and a cup in Chrome with keyboard, mouse, finger and remote; pictures in .e2e/
npm run rides        # tables: how the rivals ride (rides -- 60 alps 1)
npm run screenshots  # the pictures of this page
```

`src/core/` is the game without a screen: mountains, physics, rivals. `src/view/` draws, `src/audio/` sounds, `src/game/`
is the course of a race and a cup, `src/ui/` is the menus and the controls. Why things are the way they are:
[docs/decisions.md](docs/decisions.md). Every push to `main` publishes the site and builds the APK.

The code is under the [MIT licence](LICENSE). The font is Exo 2 under the [SIL Open Font License](src/assets/fonts/exo-2-OFL.txt).
