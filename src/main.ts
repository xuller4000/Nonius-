import 'katex/dist/katex.min.css';
import './ui/stil.css';

const q = new URLSearchParams(location.search);
document.documentElement.classList.toggle('mac', q.get('mac') === '1');
void window.nonius.akzent().then((a) => { if (a) document.documentElement.style.setProperty('--akzent', a); }).catch(() => undefined);
const app = document.getElementById('app')!;
if (q.get('art') === 'start') void import('./ui/start').then((m) => m.start(app)); else void import('./ui/fenster').then((m) => m.fenster(app));
