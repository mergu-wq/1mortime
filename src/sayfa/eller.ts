/** El, yumruk ve ayak: `araclar/uzuv_ciz.py` ile önceden ışın izlemeyle çizilmiş kareler, sahnenin üstünde saydam bir tuvalde oynatılır. */
export type Uzuv = 'tokat' | 'yumruk' | 'tekme';
interface Bilgi { pikselMetre: number; kare: Record<Uzuv, ([number, number, number, number] | null)[]> }

/** [başlangıç ms, kare]. Değme 4. karede, 150. milisaniyede. */
const AKIS: [number, number][] = [[0, 0], [35, 1], [75, 2], [112, 3], [150, 4], [200, 5], [270, 4], [320, 3], [360, 2], [405, 1], [450, 0]];
const SON = 490;
/** Değme düzleminde ekran yüksekliğinin karşılığı (m). */
const GORUS = 0.69;

export class Eller {
  private readonly tuval = document.createElement('canvas');
  private bilgi: Bilgi | null = null;
  private readonly resim = new Map<string, ImageBitmap>();
  private no = 0;
  hazir = false;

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
      if (k) this.resim.set(`${ad}${i}`, await createImageBitmap(await (await this.al(`./dov/${ad}${i}.webp`)).blob()));
    })));
    this.bilgi = bilgi; this.hazir = true;
  }

  /** `x`, `y`: değme noktası (CSS pikseli). `yon` 1: soldan gelir; −1: ayna görüntüsü, sağdan. */
  vur(tur: Uzuv, x: number, y: number, yon: number): void {
    const bilgi = this.bilgi, c = this.tuval.getContext('2d'); if (!bilgi || !c) return;
    const oran = Math.min(2, devicePixelRatio);
    this.tuval.width = Math.round(innerWidth * oran); this.tuval.height = Math.round(innerHeight * oran);
    const olcek = Math.min(innerHeight, innerWidth * 1.4) / GORUS / bilgi.pikselMetre;
    const no = ++this.no, t0 = performance.now();
    const ciz = (): void => {
      if (no !== this.no) return;
      const t = performance.now() - t0;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.tuval.width, this.tuval.height);
      if (t >= SON) return;
      const i = AKIS.filter(([an]) => an <= t).at(-1)![1], k = bilgi.kare[tur][i], r = this.resim.get(`${tur}${i}`);
      if (k && r) {
        c.setTransform(oran * olcek * yon, 0, 0, oran * olcek, oran * x, oran * y);
        c.drawImage(r, k[0], k[1], k[2], k[3]);
      }
      requestAnimationFrame(ciz);
    };
    ciz();
  }
}
