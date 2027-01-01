# Decisions

Short notes on choices that are not obvious from the code.

## Physics

- The numbers and the order of operations come from the owner's test bench. The control descents are in
  `src/core/ski.test.ts`; the core gives the same numbers as the bench to the last digit:

  | Mountain | Юрко | Ксеня | Дзвінка |
  |---|---|---|---|
  | 29 | 66.38 s, 5 falls | 55.77 s, 0 | 49.40 s, 0 |
  | 54 | 59.76 s, 1 fall | 55.51 s, 0 | 49.29 s, 0 |

- With the flight of section 5 of the assignment the numbers changed, as they had to. The new control descents, in the same
  test:

  | Mountain | Юрко | Ксеня | Дзвінка |
  |---|---|---|---|
  | 29 | 63.34 s, 4 falls | 55.76 s, 0 | 49.40 s, 0 |
  | 54 | 56.97 s, 0 falls | 55.52 s, 0 | 49.29 s, 0 |

- Falls in a descent of a bot that goes 12% over the limit and jerks the steering (usual level, 120 descents):

  | | Assignment | Here |
  |---|---|---|
  | as on the bench | 2.3 | 2.3 to 2.5 |
  | the skis turn in the air, the bot does not steer | 2.4 | 2.42 |
  | the bot lines them up | 1.8 | 1.68 |
  | lines them up and bends the knees | 1.2 | 1.17 |

- The ski that comes off stays in the game: it slides about fifty metres, sticks upright in the snow and waits there. Riding
  past within seven metres is enough to pick it up. Someone who has passed it is not punished for the whole mountain: the
  ski sets off again and catches up. Whether it is funny only a person can say; if it is not, `TEARS` in `ski.ts` set to
  `Infinity` removes it.
- Skis more than 60° across the way at the touch are always a fall, unless one moves slower than 2 m/s: there the way one
  moves means nothing.
- A step is 1/120 s and the picture moves on between two steps, so the ride does not depend on the frame rate.
- In the air time on the screen goes at 0.62 of the real pace, as on the bench: one has to see where to land. The race
  clock counts the real time.

## Mountains

- The bench's generator is kept as the land `BENCH`: the control descents run on it. The lands of the game are other sets
  of the same parameters.
- The walls of the bowl come down below the finish. On the bench they ended at once and stood there as two white
  pyramids. Nothing above the finish line changed.
- A drawing of Alaska without a ridge between some two bands is thrown away: its ridges stand everywhere.
- `max` of a pass is measured by jumping off it with the rules of the chosen level, so a change of the level changes only
  the signs, not the mountain.
- The medians on the signs, km/h, by the height of the cliff. The assignment has 97 / 83 / 79 for 6 m and 68 / 61 / 61 for 8 m;
  these are other mountains, with their own run-outs under the cliffs.

  | Land, level | 4 m | 5 m | 6 m | 7 m | 8 m | 9 m | 10 m |
  |---|---|---|---|---|---|---|---|
  | Carpathians, easy | any | 122 | 94 | 79 | no cliffs | no cliffs | no cliffs |
  | Carpathians, usual | 122 | 97 | 79 | 68 | no cliffs | no cliffs | no cliffs |
  | Carpathians, hard | 112 | 86 | 76 | 65 | no cliffs | no cliffs | no cliffs |
  | Japan, easy | any | any | 119 | 94 | 79 | 65 | no cliffs |
  | Japan, usual | any | 119 | 94 | 76 | 68 | 58 | no cliffs |
  | Japan, hard | any | 108 | 86 | 72 | 65 | 58 | no cliffs |
  | Alps, easy | no cliffs | any | 94 | 76 | 65 | 58 | 50 |
  | Alps, usual | no cliffs | 97 | 79 | 65 | 58 | 50 | 47 |
  | Alps, hard | no cliffs | 90 | 72 | 65 | 54 | 50 | 47 |
  | Alaska, easy | any | any | 104 | 86 | 72 | 61 | no cliffs |
  | Alaska, usual | any | 108 | 86 | 76 | 65 | 58 | no cliffs |
  | Alaska, hard | 122 | 97 | 79 | 72 | 61 | 54 | no cliffs |

## Rivals

- They live by the same physics and make their mistakes by a seed of the mountain, the person and the attempt: the same
  mountain gives the same race to everybody, but «Again» gives a new descent of the same friends.
- Before the start each of them tries some ways in the head and takes one by their character. Dzvinka tries the seven best.
- Every bot but Yurko looks for gaps between the trees and brakes by a forecast (`brakes.ts`), not by a fixed distance:
  otherwise the careful ones fell on trees and on icy run-ups, which looked stupid and not human. The same forecast turns
  the sign red and says «Brake!»: the word while braking still helps, the red when it is too late for the number on the
  sign.
- The three of a race are one who falls or jumps, one who is steady and one who is hard to beat (`company`).
- How they ride: 200 mountains of every land on every level (`npm run rides`). The median time in seconds and the falls in a
  descent. A «good descent» is a bot that thinks like Дзвінка and rides closer to the limits, with a slightly shaking hand.

  | Land, level | Юрко | Ксеня | Дзвінка | Остап | Соломія | Дід Михась | Good descent | Beats Дзвінка | A thought-out way gives |
  |---|---|---|---|---|---|---|---|---|---|
  | Carpathians, easy | 61.6 / 1.95 | 65.8 / 0.15 | 54.1 / 0.13 | 56.9 / 0.14 | 57.4 / 0.32 | 72.0 / 0.00 | 51.3 / 0.17 | 95% | 7.0 s (2.7 to 13.4) |
  | Carpathians, usual | 60.3 / 1.75 | 59.2 / 0.26 | 51.7 / 0.17 | 54.9 / 0.20 | 54.1 / 0.45 | 62.1 / 0.00 | 51.4 / 0.20 | 73% | 6.8 s (2.7 to 13.3) |
  | Carpathians, hard | 59.4 / 1.79 | 57.0 / 0.23 | 51.5 / 0.18 | 54.7 / 0.18 | 53.3 / 0.52 | 58.2 / 0.01 | 51.4 / 0.19 | 64% | 7.1 s (2.7 to 13.2) |
  | Japan, easy | 64.2 / 1.47 | 66.6 / 0.04 | 56.5 / 0.01 | 59.8 / 0.03 | 59.4 / 0.13 | 72.0 / 0.00 | 55.1 / 0.04 | 93% | 6.3 s (2.0 to 11.2) |
  | Japan, usual | 63.0 / 1.55 | 61.0 / 0.07 | 55.7 / 0.01 | 59.4 / 0.06 | 57.0 / 0.14 | 62.3 / 0.00 | 55.2 / 0.04 | 71% | 6.3 s (1.7 to 11.2) |
  | Japan, hard | 62.7 / 1.68 | 59.7 / 0.09 | 55.1 / 0.03 | 58.9 / 0.04 | 56.3 / 0.15 | 58.6 / 0.00 | 55.2 / 0.04 | 44% | 6.4 s (1.7 to 11.0) |
  | Alps, easy | 56.8 / 0.49 | 64.4 / 0.14 | 51.9 / 0.03 | 57.1 / 0.07 | 55.5 / 0.17 | 70.3 / 0.00 | 48.2 / 0.09 | 97% | 7.3 s (2.7 to 13.7) |
  | Alps, usual | 57.5 / 0.72 | 58.2 / 0.12 | 48.9 / 0.05 | 55.5 / 0.12 | 51.9 / 0.18 | 60.7 / 0.00 | 48.5 / 0.07 | 72% | 7.6 s (2.9 to 14.0) |
  | Alps, hard | 57.7 / 0.81 | 55.6 / 0.09 | 48.4 / 0.04 | 54.9 / 0.12 | 50.9 / 0.24 | 56.7 / 0.01 | 48.2 / 0.09 | 57% | 7.6 s (2.5 to 14.4) |
  | Alaska, easy | 55.9 / 0.35 | 65.1 / 0.03 | 52.2 / 0.03 | 57.3 / 0.04 | 56.1 / 0.06 | 71.9 / 0.00 | 47.6 / 0.06 | 99% | 6.1 s (2.8 to 11.3) |
  | Alaska, usual | 55.3 / 0.42 | 58.8 / 0.04 | 48.8 / 0.03 | 55.6 / 0.05 | 52.0 / 0.09 | 62.0 / 0.00 | 48.0 / 0.06 | 82% | 6.3 s (2.8 to 12.0) |
  | Alaska, hard | 55.5 / 0.41 | 56.6 / 0.06 | 48.3 / 0.04 | 55.1 / 0.05 | 50.6 / 0.09 | 57.8 / 0.00 | 48.0 / 0.06 | 71% | 6.4 s (2.9 to 12.2) |

  The longest of these 14 400 descents took 85 s: nobody is stuck anywhere, and neither is somebody
  who presses nothing at all. On every one of the 200 mountains of every land
  a careful skier (14 to 21 m/s at most, 20 to 25% under the limits) gets down without a fall by one of the six ways tried.
  That was counted on the usual level for all the lands (it is in the tests), on the hard one too, and on the easy one for
  the Carpathians and the Alps.
- Дід Михась does not fall: where his way throws him he tries it slower, and then another one. On two or three of the 2400
  mountains and levels even that does not help, and he falls once.
- Дзвінка never bends her knees before a landing, not even on the hard level, where the others do. With bent knees a good
  descent beat her there only on 24 to 34% of the mountains, and the assignment wants her to lose to it on any level.

## The race and the menus

- The next mountain is the one behind the first menu, so a race starts without waiting. The mountain comes from the worker
  first and the rivals after it: while one looks at the slope they are already skiing.
- «Again» starts at once and keeps the flags. In the cup there is no «Again» and no key R: every attempt counts, and the
  second one begins with a look at the mountain.
- The lines after the finish run in the time of the race, about eight times faster than it was.
- A cliff that forgives any speed has no number, and in the ride an arrow instead of the round sign.
- A cup takes about nine minutes: six descents of 50 to 60 s, some 10 s for the lines and the table after each, and half a
  minute for a look at every mountain. This is a sum, not a measurement: how long a person looks, only a person knows.
- On the first start «Race» asks about the exercises once. An address with a mountain in it opens the mountain at once.
- The rows of labels on the mountain move apart by themselves, and each label is one line high, or it would lie on the band above;
  on a phone a press beside a label takes the nearest pass.
- The mouse steers from where it was at the start, and «Again» lies by the left edge of the window: a full press to that
  side fits into the room there is before the edge, or nobody could turn left after «Again».
- For 0.65 s after the finish OK and Space do nothing: they still belong to the last jump.
- Records of 80 mountains are kept, the last 12 of them with a ghost: ten frames a second in whole numbers, about 15 KB each.
- The attempt of the cup and the record are written on the finish line itself, before the skier has stopped: leaving in
  that second loses nothing. If the cup has gone on in another tab, only the attempt that it waits for counts.
- A cup in which nobody has ridden yet follows the land and the level of the settings.
- Going home by a button also takes the browser's history one step back, or the Back of a phone would do nothing once.
- While a mountain is on its way there are no labels to press: they would still be those of the old one.
- The word «Brake!» comes when braking from here on would leave 3 m/s to spare. A bot that never brakes on its own and answers
  the word after 0.35 s lands at least 92% of the cliffs with a limit, in the Alps too (`brakes.test.ts`).
- The weather belongs to the mountain: clear, snowfall or mist by its number (`lookOf`). It changes only the light and the
  air, never the ride, and the sun never goes out: the relief has to be read.
- The worker keeps the last mountain and the ways that the rivals have chosen on it: the second attempt costs it a tenth of
  the first one.

## Sound

- Everything is computed: loops of noise for the wind, the edges and the ice, short tones for the rest. The instruments of
  the music (`voices.ts`) come from Kryha, the horn and the koto are new, and so are all four melodies.
- The call at the start takes as long as the countdown. The trembita and the alphorn play only the notes that a pipe
  without holes has.

- The loudness of every sound was measured in an `OfflineAudioContext`, not heard: wind at 110 km/h −17 dB, a hard landing
  −15 dB, everything at once peaks at 0.7, the melodies −16 to −20 dB.

## Drawing

- WebGL 1 without a library. A worker builds the mountain and all its triangles; the page only draws.
- Three pictures. *Full* lights every pixel (`highp`), *simple* has its light worked out beforehand in the vertices and one
  texture, *plain* has no texture and fewer triangles. `auto` starts simple on a television and full elsewhere, watches
  the pace of a ride and steps down between rides, never in the middle of one.
- The brightest snow is squeezed under 1 (`tone`), otherwise the sunny side burns out and its relief is lost.
- The woods of the far slopes are painted on the ground, trees stand only near. The mist in the valley hides where one
  ends and the other begins, and costs nothing.
- Measured on a television (Xiaomi MiTV-MSSP1, Android 9, WebView 138) with the APK 1.0.3 on 1 January 2027: the picture
  `auto`, which is *simple* at 1280×720 there, the Carpathians, «Легко», one descent of 66 s to the finish with nothing
  pressed. 34 frames a second on average, 1% late, the longest 83 ms, 47 to 61 thousand triangles seen on that mountain. So the even 30 holds
  there. The other lands, the harder levels and *plain* were not measured.

## Repository

- `TASK.md` and `prototype.html` are not committed, as in Kryha: they are the owner's own papers.

## What only the owner can check

1. **The TV.** Install the APK, turn on the frame counter in the settings, ride with the picture «проста» and then
   «найпростіша». The settings show the last descent: frames a second, late frames, the longest one. The aim is an even 30.
   One easy descent in the Carpathians holds it (see «Drawing»); the other lands are still to be ridden.
2. **The feel of a turn** with the mouse, with a finger and with a remote: nobody here has hands.
3. **The flight**: does it save, does the word after a landing explain it, is 0.62 of the real pace right.
4. **The ski that runs away** (a landing above 18 m/s across the slope, for example a 9 m cliff at 85 km/h): funny or not.
5. **Sound and music by ear**, the trembita at the start above all. The numbers only say that nothing is too loud.
6. **Дзвінка on «Звично»**: a good descent should beat her, but not every time. Bots say what the table under «Rivals» says;
   people ride differently. And does a cup take 8 to 12 minutes?
7. **The exercises**: do they take about two minutes, and does a person who has never played understand them.
8. **The jokes of the friends** and the invented names of the mountains.
