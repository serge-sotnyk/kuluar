// The icon and the TV banner: a snowy couloir between two rocks in the light
// of a morning, a track down it, and a flag.

type Mode = 'rounded' | 'square' | 'maskable' | 'foreground';
type P = [number, number];

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** The picture in a square of 100 units around (50, 50); painted a good deal beyond it, so any shape can be cut out. */
function scene(g: CanvasRenderingContext2D): void {
  const poly = (color: string | CanvasGradient, ...p: P[]): void => {
    g.fillStyle = color;
    g.beginPath();
    p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
  };
  const sky = g.createLinearGradient(0, -20, 0, 62);
  sky.addColorStop(0, '#5d83cf');
  sky.addColorStop(0.62, '#c4cdee');
  sky.addColorStop(1, '#ffd3a8');
  poly(sky, [-200, -80], [300, -80], [300, 180], [-200, 180]);
  // The ranges behind.
  poly('#a9b4e0', [-200, 52], [-60, 30], [-20, 40], [8, 22], [40, 42], [70, 26], [104, 40], [150, 22], [300, 52], [300, 180], [-200, 180]);
  // Snow between the rocks, and below them.
  const snow = g.createLinearGradient(20, 0, 90, 0);
  snow.addColorStop(0, '#ffffff');
  snow.addColorStop(0.55, '#fdeef0');
  snow.addColorStop(1, '#b9c6ee');
  poly(snow, [-200, 90], [-60, 60], [22, 40], [50, 18], [78, 40], [160, 62], [300, 90], [300, 180], [-200, 180]);
  // The left rock: lit on its left side, dark towards the couloir.
  poly('#8a6a66', [-60, 74], [2, 26], [14, 32], [27, 4], [33, 20], [26, 58], [6, 78], [-30, 82]);
  poly('#3b3352', [27, 4], [36, 16], [43, 24], [39, 44], [30, 66], [16, 76], [22, 56], [24, 36]);
  poly('#ffffff', [27, 4], [31, 13], [27, 18], [24, 15], [19, 23], [17, 27]);
  // The right rock: in the shade.
  poly('#4a4062', [160, 76], [98, 30], [90, 34], [74, 0], [64, 16], [57, 26], [62, 46], [72, 66], [92, 80], [130, 84]);
  poly('#2d2745', [74, 0], [64, 16], [57, 26], [62, 46], [72, 66], [84, 75], [76, 52], [78, 30]);
  poly('#cfd9f6', [74, 0], [69, 9], [73, 14], [77, 12], [83, 22], [84, 20]);
  // A track, two lines that wind down.
  for (const s of [-1, 1]) {
    g.strokeStyle = '#7f92d2';
    g.lineCap = 'round';
    let [px, py] = [0, 0];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const y = 29 + t * t * 45 + t * 12;
      const wide = 0.5 + t * 2.1;
      const x = 50 + Math.sin(t * 7.2 + 0.4) * (2 + t * 13) + s * wide;
      if (i) {
        g.lineWidth = 0.5 + t * 1.7;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(x, y);
        g.stroke();
      }
      [px, py] = [x, y];
    }
  }
  // The flag.
  g.strokeStyle = '#2a2138';
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(38, 78);
  g.lineTo(38, 47);
  g.stroke();
  poly('#e8431f', [38, 46], [60, 53.5], [38, 61]);
}

export function icon(size: number, mode: Mode): HTMLCanvasElement {
  const [c, g] = canvas(size, size);
  if (mode === 'rounded') {
    const r = size * 0.22;
    g.beginPath();
    g.moveTo(r, 0);
    g.arcTo(size, 0, size, size, r);
    g.arcTo(size, size, 0, size, r);
    g.arcTo(0, size, 0, 0, r);
    g.arcTo(0, 0, size, 0, r);
    g.clip();
  }
  // Launchers cut a maskable icon to a circle of 80%, and the layer to 61%.
  const k = mode === 'maskable' ? 0.84 : mode === 'foreground' ? 0.68 : 1;
  g.translate(size / 2, size / 2);
  g.scale((size / 100) * k, (size / 100) * k);
  g.translate(-50, -46);
  scene(g);
  return c;
}

export function banner(w: number, h: number, title: string): HTMLCanvasElement {
  const [c, g] = canvas(w, h);
  g.save();
  g.translate(w * 0.79, h * 0.5);
  g.scale(h / 88, h / 88);
  g.translate(-50, -44);
  scene(g);
  g.restore();
  const shade = g.createLinearGradient(0, 0, w * 0.72, 0);
  shade.addColorStop(0, 'rgba(27,36,64,0.92)');
  shade.addColorStop(0.62, 'rgba(27,36,64,0.72)');
  shade.addColorStop(1, 'rgba(27,36,64,0)');
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fffdf9';
  g.font = `italic 800 ${h * 0.27}px 'Exo 2'`;
  g.textBaseline = 'middle';
  g.fillText(title, w * 0.07, h * 0.47);
  g.fillStyle = '#e8431f';
  g.fillRect(w * 0.075, h * 0.66, w * 0.16, h * 0.035);
  return c;
}
