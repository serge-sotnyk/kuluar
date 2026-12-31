# Decisions

Short notes on choices that are not obvious from the code.

## Physics

- The numbers and the order of operations come from the owner's test bench. The control descents are in
  `src/core/ski.test.ts`; the core gives the same numbers as the bench to the last digit:

  | Mountain | Юрко | Ксеня | Дзвінка |
  |---|---|---|---|
  | 29 | 66.38 s, 5 falls | 55.77 s, 0 | 49.40 s, 0 |
  | 54 | 59.76 s, 1 fall | 55.51 s, 0 | 49.29 s, 0 |

- A step is 1/120 s and the picture moves on between two steps, so the ride does not depend on the frame rate.
- In the air time on the screen goes at 0.62 of the real pace, as on the bench: one has to see where to land. The race
  clock counts the real time.

## Mountains

- The bench's generator is kept as the land `BENCH`: the control descents run on it. The lands of the game are other sets
  of the same parameters.
- The walls of the bowl come down below the finish. On the bench they ended at once and stood there as two white
  pyramids. Nothing above the finish line changed.

## Drawing

- WebGL 1 without a library. A worker builds the mountain and all its triangles; the page only draws.
- Three pictures. *Full* lights every pixel (`highp`), *simple* has its light worked out beforehand in the vertices and one
  texture, *plain* has no texture and fewer triangles. `auto` starts simple on a television and full elsewhere, watches
  the pace of a ride and steps down between rides, never in the middle of one.
- The brightest snow is squeezed under 1 (`tone`), otherwise the sunny side burns out and its relief is lost.
- The woods of the far slopes are painted on the ground, trees stand only near. The mist in the valley hides where one
  ends and the other begins, and costs nothing.

## Repository

- `TASK.md` and `prototype.html` are not committed, as in Kryha: they are the owner's own papers.
