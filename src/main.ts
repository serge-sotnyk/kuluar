import './ui/fonts.css';
import './ui/app.css';
import { App } from './ui/app.ts';

const app = new App(document.getElementById('app')!);
// The signs are painted with the game's font, so wait for it, but not for long.
const fonts = ['500', '700', '800', 'italic 800'].map((f) => document.fonts.load(`${f} 20px 'Exo 2'`, 'Аa1'));
void Promise.race([Promise.allSettled(fonts), new Promise((r) => setTimeout(r, 1500))]).then(() => app.start());

// For the browser checks (tools/e2e) and for a look at the state from the console.
Object.assign(window, { kuluar: app });
