/** El, yumruk ve ayak: `araclar/uzuv_ciz.py` ile önceden ışın izlemeyle çizilmiş kareler, sahnenin üstünde saydam bir tuvalde oynatılır. */
const DEGME = 150;
export type Uzuv = 'tokat' | 'yumruk' | 'tekme';
interface Kol { x: number; y: number; w: number; h: number; uc: [number, number] }
interface Yumruklar { gen: number; yuk: number; el: Record<'sol' | 'sag', Kol> }
interface Bilgi { pikselMetre: number; kare: Record<'tokat' | 'tekme', ([number, number, number, number] | null)[]> }

/** [başlangıç ms, kare]. Değme 4. karede, 150. milisaniyede. */
const AKIS: [number, number][] = [[0, 0], [35, 1], [75, 2], [112, 3], [150, 4], [200, 5], [270, 4], [320, 3], [360, 2], [405, 1], [450, 0]];
const SON = 490;
/** Değme düzleminde ekran yüksekliğinin karşılığı (m). */
const GORUS = 0.69;

export class Eller {
  private readonly tuval = document.createElement('canvas');
  private bilgi: Bilgi | null = null;
  private readonly resim = new Map<string, ImageBitmap>();
  private hazirda = false;
  private gorunur: () => boolean = () => false;
  private yumruk: Yumruklar | null = null;
  private atilan: { x: number; y: number; taraf: 'sol' | 'sag'; an: number } | null = null;
  private vurus: { tur: 'tokat' | 'tekme'; x: number; y: number; yon: number; an: number } | null = null;
  hazir = false;

  /** Yumruk seçiliyken iki el hazırda bekler (`gorunur` sahne açıkken doğru döner). */
  bekle(acik: boolean, gorunur: () => boolean): void { this.hazirda = acik; this.gorunur = gorunur; }

  constructor() {
    this.tuval.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:4';
    document.body.append(this.tuval);
    void this.yukle().catch((e) => console.error('eller', e));
  }

  private async al(yol: string): Promise<Response> {
    const y = await fetch(yol); if (!y.ok) throw new Error(`${yol}: ${y.status}`); return y;
  }

  private async yukle(): Promise<void> {
    const bilgi = (await (await this.al('./dov/kareler.json')).json()) as Bilgi;
    await Promise.all(Object.entries(bilgi.kare).flatMap(([ad, liste]) => liste.map(async (k, i) => {
      if (k && ad !== 'yumruk') this.resim.set(`${ad}${i}`, await createImageBitmap(await (await this.al(`./dov/${ad}${i}.webp`)).blob()));
    })));
    const yumruk = (await (await this.al('./dov/yumruk.json')).json()) as Yumruklar;
    for (const ad of ['sol', 'sag'] as const) this.resim.set(ad, await createImageBitmap(await (await this.al(`./dov/yumruk_${ad}.webp`)).blob()));
    this.yumruk = yumruk; this.bilgi = bilgi; this.hazir = true;
    requestAnimationFrame(this.ciz);
  }

  /** `x`, `y`: değme noktası (CSS pikseli). `yon` 1: soldan gelir; −1: sağdan. */
  vur(tur: Uzuv, x: number, y: number, yon: number): void {
    const an = performance.now();
    if (tur === 'yumruk') this.atilan = { x, y, taraf: yon > 0 ? 'sol' : 'sag', an };
    else this.vurus = { tur, x, y, yon, an };
  }

  private readonly ciz = (simdi: number): void => {
    requestAnimationFrame(this.ciz);
    const c = this.tuval.getContext('2d'); if (!c || !this.bilgi || !this.yumruk) return;
    const oran = Math.min(2, devicePixelRatio), gen = Math.round(innerWidth * oran), yuk = Math.round(innerHeight * oran);
    if (this.tuval.width !== gen || this.tuval.height !== yuk) { this.tuval.width = gen; this.tuval.height = yuk; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, gen, yuk);
    if (!this.gorunur()) return;
    const t = performance.now();
    if (this.atilan && t - this.atilan.an > SON) this.atilan = null;
    if (this.vurus && t - this.vurus.an > SON) this.vurus = null;
    if (this.hazirda || this.atilan) for (const ad of ['sol', 'sag'] as const) this.yumrukCiz(c, oran, ad, t, simdi);
    const v = this.vurus; if (!v) return;
    const olcek = Math.min(innerHeight, innerWidth * 1.4) / GORUS / this.bilgi.pikselMetre;
    const i = AKIS.filter(([an]) => an <= t - v.an).at(-1)![1], k = this.bilgi.kare[v.tur][i], r = this.resim.get(`${v.tur}${i}`);
    if (k && r) { c.setTransform(oran * olcek * v.yon, 0, 0, oran * olcek, oran * v.x, oran * v.y); c.drawImage(r, k[0], k[1], k[2], k[3]); }
  };

  /** Fotoğraftan kesilmiş el: köşede hazır durur; vururken boğum değme noktasına atılır, derinlikte küçülür. */
  private yumrukCiz(c: CanvasRenderingContext2D, oran: number, ad: 'sol' | 'sag', t: number, simdi: number): void {
    const y = this.yumruk!, k = y.el[ad], r = this.resim.get(ad)!;
    const s = Math.min((innerHeight / y.yuk) * 0.95, (innerWidth / y.gen) * 1.25), yan = ad === 'sol' ? -1 : 1;
    // Boğumun bekleme yeri: sol el sol alt köşeden, sağ el sağ alt köşeden ölçülür. Hafif soluma salınımı.
    const salin = Math.sin(simdi / 520 + yan) * 5 * s;
    const bx = ad === 'sol' ? k.uc[0] * s : innerWidth - (y.gen - k.uc[0]) * s, by = innerHeight - (y.yuk - k.uc[1]) * s + salin;
    const a = this.atilan?.taraf === ad ? this.atilan : null;
    const ciz = (ilerleme: number, saydam: number): void => {
      // ilerleme: −0.12 geri çekilme, 0 hazır, 1 değme
      const px = bx + ((a?.x ?? bx) - bx) * ilerleme, py = by + ((a?.y ?? by) - by) * ilerleme, o = s * (1 - 0.22 * Math.max(0, ilerleme));
      c.globalAlpha = saydam;
      c.setTransform(oran * o, 0, 0, oran * o, oran * px, oran * py);
      c.drawImage(r, k.x - k.uc[0], k.y - k.uc[1], k.w, k.h);
      c.globalAlpha = 1;
    };
    if (!a) { ciz(0, 1); return; }
    const an = t - a.an, p = yol(an);
    if (an > 55 && an < DEGME) for (const geri of [36, 24, 12]) ciz(yol(an - geri), 0.22); // hareket izi
    ciz(p, 1);
  }
}

/** Yumruğun zaman eğrisi: kısa geri çekiliş, hızlanan atılış, kısa bekleme, yumuşak dönüş. */
function yol(an: number): number {
  if (an < 55) return -0.12 * Math.sin((an / 55) * (Math.PI / 2));
  if (an < DEGME) return -0.12 + 1.12 * ((an - 55) / (DEGME - 55)) ** 2;
  if (an < 215) return 1 + 0.04 * Math.sin(((an - DEGME) / (215 - DEGME)) * Math.PI);
  return 1 - (1 - (1 - Math.min(1, (an - 215) / (SON - 215))) ** 2);
}
