/** Kaydın rengi; sakal gölgesi soğutur. */
fn tenRengi(d: Deri) -> vec3f { return mix(deriRenk(d.melanin, d.kan, d.oksijen), vec3f(0.05, 0.055, 0.065), SAKAL * d.sakal); }
// Kılın deriye etkisi: 0: saç tabakası (kilT: τ̄/1,5; ileri albedo), 1: kök karartması ve sakal gölgesi çarpanı (kilK). birles.wgsl birleştirir. Kıl yokken 1×1 etkisiz doku.
@bag var kilH: texture_2d_array<f32>;
/** Derinin alanı kaç katına çıktı (fizik gerinimi). */
fn alanKat(uv: vec2f) -> f32 { let e = textureSampleLevel(yuzH, orn, uv, 0, 0.0).xyz; return sqrt(max(0.2, (1.0 + 2.0 * e.x) * (1.0 + 2.0 * e.y) - 4.0 * e.z * e.z)); }
/** Kıl sayısı değişmez, deri açılır: gerilen yerde örtü ve kök boyası 1 / alan ile seyrelir. Yoksa çekilen yanağın sakalı koyu lekeye dönüyordu (katın altı L* 18, kılsız 27). */
fn kilTau(uv: vec2f) -> vec4f { let t = textureSampleLevel(kilH, orn, uv, 0, 0.0); return vec4f(t.r / clamp(alanKat(uv), 1.0, 4.0), t.gba); }
fn kilKok(uv: vec2f) -> vec3f { return pow(max(textureSampleLevel(kilH, orn, uv, 1, 0.0).rgb, vec3f(1e-3)), vec3f(1.0 / clamp(alanKat(uv), 1.0, 4.0))); }
fn kilIsik(t: vec4f, nw: f32) -> f32 { let e = exp(-1.5 * t.r / max(nw, 0.15)); return e + (1.0 - e) * t.g; }
fn kilOrtam(t: vec4f) -> f32 { let k = exp(-1.55 * 0.785 * 1.5 * t.r); return k + (1.0 - k) * t.g; }
// Kan: b/b₀ ve oksijen; basılan yer solar, bırakınca kızarır. Yokken 1×1 etkisiz doku (1, OKS0). 0: gerinim (εuu, εvv, εuv, kPa), 1: kan.
@bag var yuzH: texture_2d_array<f32>;
fn kanli(d: Deri, uv: vec2f) -> Deri { var o = d; let k = textureSampleLevel(yuzH, orn, uv, 1, 0.0); let b = max(k.r, 0.0); let taban = mix(0.5, 0.92, clamp((alanKat(uv) - 1.0) * 3.0, 0.0, 1.0)); /* basılan yer solar, çekilen yer solmaz: hedef resimde çekilen yanak kızarır (ton 47 → 42 derece), bizde sararıyordu (44 → 47) */ o.kan *= select(b, mix(b, 1.0, taban), b < 1.0); /* basınç derin damarı boşaltmaz: kan 0 olunca yalnız melanin kalıyor, ten sarı mum gibi duruyordu (yanak a* 3; %30 tabanla 14, dinlenmede 25) */ o.oksijen += k.g - OKS0; let kat_ = alanKat(uv); o.sakal /= clamp(kat_, 1.0, 4.0); o.melanin /= clamp(kat_, 0.75, 2.5); /* gerilen deride melanin de alana yayılır: yalnız kan seyrelince çekilen yanak zeytin sarısına dönüyordu (ton 38 → 49 derece) */ return o; }
