/** CİMBOMLU DÖV: tokat, yumruk, tekme; savrulma, ses, yazı, yıldız, sayaç ve sinir barı. Deri, vuruş anında `bas` / `surukle` / `birak` iletileriyle oynatılır. Kan ve yara yok. */
import type { Girdi } from './ileti.ts';
import { Eller } from './eller.ts';

const VURUS = {
  tokat: { ad: 'Tokat', im: '🖐️', guc: 6, ses: 1900, boy: 0.09, yazi: ['ŞLAK!', 'ŞAK!', 'PAT!'], it: 0.28, don: 3 },
  yumruk: { ad: 'Yumruk', im: '👊', guc: 9, ses: 420, boy: 0.14, yazi: ['GÜM!', 'BAM!', 'PAT!'], it: 0.2, don: 2 },
  tekme: { ad: 'Tekme', im: '🦶', guc: 14, ses: 180, boy: 0.24, yazi: ['DAN!', 'GÜÜM!', 'KÜT!'], it: 0.36, don: 5 },
} as const;
type Tur = keyof typeof VURUS;

const BICEM = `
#dov { position: fixed; inset: 0; pointer-events: none; font-family: system-ui, "Segoe UI", sans-serif; color: #fff; z-index: 5; user-select: none; }
#dov .ust { position: absolute; top: calc(env(safe-area-inset-top) + 12px); left: 50%; transform: translateX(-50%); width: min(420px, calc(100vw - 32px)); text-align: center; }
#dov h1 { margin: 0 0 6px; font-size: 26px; font-weight: 900; letter-spacing: .08em; color: #fdb912; text-shadow: 2px 2px 0 #a90432; }
#dov .bar { height: 12px; border-radius: 6px; background: #ffffff22; overflow: hidden; }
#dov .bar i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, #fdb912, #a90432); transition: width .15s; }
#dov .say { margin-top: 5px; font-size: 13px; opacity: .85; }
#dov .dugmeler { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; gap: 8px; }
#dov button { pointer-events: auto; font: 700 12px/1.2 system-ui, sans-serif; color: #fff; background: #17171acc; border: 2px solid #ffffff33; border-radius: 12px; min-width: 68px; padding: 8px; cursor: pointer; }
#dov button b { display: block; font-size: 26px; }
#dov button[aria-pressed=true] { border-color: #fdb912; background: #a90432cc; }
#dov .yazi, #dov .yildiz { position: absolute; translate: -50% -50%; }
#dov .yazi { font-size: 46px; font-weight: 900; color: #fdb912; -webkit-text-stroke: 2px #a90432; } #dov .yildiz { font-size: 30px; }
#dov .pes { position: absolute; left: 50%; top: 40%; translate: -50% -50%; text-align: center; font-size: 56px; font-weight: 900; color: #fdb912; text-shadow: 3px 3px 0 #a90432; }
#dov [hidden] { display: none; }
@media (max-width: 699px) { #dov .dugmeler { left: 50%; top: 96px; transform: translateX(-50%); flex-direction: row; } }
`;

export class Oyun {
  private secili: Tur | null = 'yumruk';
  private sayi = 0; private sinir = 0; private kombo = 0; private sonAn = 0; private sesli = true;
  private bekleyen: { x: number; y: number; tur: Tur; sure: number } | null = null;
  private ac: AudioContext | null = null;
  private readonly eller = new Eller();

  private readonly kok = document.createElement('div');

  constructor(private readonly tuval: HTMLCanvasElement, private readonly yolla: (g: Girdi) => void, private readonly hazir: () => boolean) {
    const stil = document.createElement('style'); stil.textContent = BICEM; document.head.append(stil);
    this.kok.id = 'dov';
    this.kok.innerHTML = `<div class="ust"><h1>CİMBOMLU DÖV</h1><div class="bar" role="progressbar" aria-label="Sinir barı"><i></i></div><div class="say" aria-live="polite"></div></div>
<div class="dugmeler">${Object.entries(VURUS).map(([k, v]) => `<button data-tur="${k}"><b>${v.im}</b>${v.ad}</button>`).join('')}<button data-tur=""><b>🤏</b>Yanak</button><button data-ses><b>🔊</b>Ses</button></div>
<div class="pes" hidden>PES!<br><button data-yeni>Tekrar döv</button></div>`;
    document.body.append(this.kok);
    this.kok.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'); if (!b) return;
      if ('ses' in b.dataset) { this.sesli = !this.sesli; b.querySelector('b')!.textContent = this.sesli ? '🔊' : '🔇'; return; }
      if ('yeni' in b.dataset) { this.sayi = this.sinir = this.kombo = 0; this.kok.querySelector<HTMLElement>('.pes')!.hidden = true; }
      else this.secili = (b.dataset.tur || null) as Tur | null;
      this.ciz();
    });
    // Vuruş seçiliyken sol tık ve parmak sahnenin kendi girdisine gitmez (pencerede, yakalama aşamasında kesilir).
    addEventListener('pointerdown', (e) => {
      if (e.target !== tuval || e.button !== 0 || !this.secili) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (!this.hazir() || !this.eller.hazir || this.bekleyen || this.sinir >= 100) return;
      const x = (2 * e.clientX) / innerWidth - 1, y = 1 - (2 * e.clientY) / innerHeight;
      // Sahne yüze değdiğini `tuttu` ile bildirir; bildirmezse boşa gitmiştir.
      this.bekleyen = { x: e.clientX, y: e.clientY, tur: this.secili, sure: window.setTimeout(() => { this.bekleyen = null; this.yolla({ tur: 'birak', no: 0, iptal: true }); }, 500) };
      this.yolla({ tur: 'bas', no: 0, x, y, dokunmatik: false });
    }, true);
    this.ciz();
  }

  tuttu(el: boolean): void {
    const b = this.bekleyen; if (!el || !b) return;
    clearTimeout(b.sure);
    const v = VURUS[b.tur], yon = b.x < innerWidth / 2 ? 1 : -1;
    this.eller.vur(b.tur, b.x, b.y, yon);
    setTimeout(() => this.degdi(b, v, yon), 165);
  }

  private degdi(b: { x: number; y: number; tur: Tur }, v: (typeof VURUS)[Tur], yon: number): void {
    // Deri: birkaç karede itilip bırakılır, yaylanarak geri döner.
    for (let i = 0; i < 4; i++) setTimeout(() => this.yolla({ tur: 'surukle', no: 0, dx: (yon * v.it) / 4, dy: (b.tur === 'tekme' ? v.it : -v.it / 3) / 4 }), i * 20);
    setTimeout(() => { this.yolla({ tur: 'birak', no: 0, iptal: true }); this.bekleyen = null; }, 110);
    const an = performance.now(); this.kombo = an - this.sonAn < 1200 ? this.kombo + 1 : 1; this.sonAn = an;
    this.sayi++; this.sinir = Math.min(100, this.sinir + v.guc / 2 + Math.min(this.kombo, 10) / 5);
    this.savrul(yon, v.don); this.efekt(b.x, b.y, b.tur, yon); this.cal(v.ses, v.boy);
    if (this.sinir >= 100) setTimeout(() => { this.kok.querySelector<HTMLElement>('.pes')!.hidden = false; }, 500);
    this.ciz();
  }

  private ciz(): void {
    this.eller.bekle(this.secili === 'yumruk', this.hazir);
    this.kok.querySelectorAll<HTMLButtonElement>('button[data-tur]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.tur || null) === this.secili)));
    this.kok.querySelector<HTMLElement>('.bar i')!.style.width = `${this.sinir}%`;
    this.kok.querySelector('.say')!.textContent = `Vuruş: ${this.sayi}${this.kombo > 1 ? `  •  Kombo x${this.kombo}` : ''}`;
  }

  private savrul(yon: number, don: number): void {
    this.tuval.animate([{ transform: 'none' }, { transform: `translate(${yon * don * 9}px, ${don * 2}px) rotate(${yon * don}deg) scale(1.04)` }, { transform: `translate(${-yon * don * 3}px, 0) rotate(${-yon * don * 0.3}deg) scale(1.01)` }, { transform: 'none' }], { duration: 360, easing: 'ease-out' });
  }

  private parca(sinif: string, metin: string, x: number, y: number, kareler: Keyframe[], sure: number): void {
    const e = document.createElement('span'); e.className = sinif; e.textContent = metin; e.style.left = `${x}px`; e.style.top = `${y}px`; this.kok.append(e);
    e.animate(kareler, { duration: sure, easing: 'ease-out', fill: 'forwards' }).onfinish = () => e.remove();
  }

  private efekt(x: number, y: number, tur: Tur, yon: number): void {
    const v = VURUS[tur];
    this.parca('yazi', v.yazi[Math.floor(Math.random() * v.yazi.length)], x - yon * 60, y - 90, [{ transform: 'scale(.3)' }, { transform: 'scale(1.15) rotate(-8deg)', offset: 0.25 }, { opacity: 0, transform: 'translateY(-50px) rotate(-8deg)' }], 700);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; this.parca('yildiz', '⭐', x, y, [{ transform: 'scale(.4)' }, { opacity: 0, transform: `translate(${Math.cos(a) * 110}px, ${Math.sin(a) * 90}px) rotate(200deg)` }], 650); }
  }

  /** Kısa gürültü patlaması ve alçalan bir vurma sesi. */
  private cal(kesim: number, boy: number): void {
    if (!this.sesli) return;
    const a = (this.ac ??= new AudioContext()); void a.resume();
    const t = a.currentTime, tampon = a.createBuffer(1, Math.ceil(a.sampleRate * boy), a.sampleRate), d = tampon.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    const g = a.createBufferSource(), f = a.createBiquadFilter(), k = a.createGain(); g.buffer = tampon; f.type = 'lowpass'; f.frequency.value = kesim * 2; k.gain.value = 0.9; g.connect(f).connect(k).connect(a.destination); g.start(t);
    const o = a.createOscillator(), ok = a.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(45, t + boy); ok.gain.setValueAtTime(0.5, t); ok.gain.exponentialRampToValueAtTime(0.001, t + boy); o.connect(ok).connect(a.destination); o.start(t); o.stop(t + boy);
  }
}
