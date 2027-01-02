"""Cimbomlu Döv uzuv kareleri: MakeHuman (CC0) gövdesi, iskeleti ve derisi; Blender (bpy) Cycles ile çizilir.
Kullanım: python uzuv_ciz.py <makehuman deposu> <deri.jpg> <ayakkabi.gltf> <çıktı klasörü> [deneme]"""
import bpy, bmesh, json, math, sys, os, random
import numpy as np
from mathutils import Vector, Matrix, noise

MH, DERI, AYAKKABI, CIKTI = sys.argv[1:5]
DENEME = len(sys.argv) > 5
VERI = MH + '/makehuman/data/'
random.seed(7)

# ---------- gövde, biçim hedefleri, iskelet ----------
V, VT, F, FT, grup = [], [], [], [], ''
for s in open(VERI + '3dobjs/base.obj'):
    p = s.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': VT.append([float(x) for x in p[1:3]])
    elif p[0] == 'g': grup = p[1]
    elif p[0] == 'f' and grup == 'body':
        F.append([int(x.split('/')[0]) - 1 for x in p[1:]]); FT.append([int(x.split('/')[1]) - 1 for x in p[1:]])
V = np.array(V)
def hedef(ad, agirlik):
    for s in open(VERI + 'targets/macrodetails/' + ad + '.target'):
        p = s.split()
        if len(p) == 4 and p[0].isdigit(): V[int(p[0])] += agirlik * np.array([float(x) for x in p[1:]])
hedef('caucasian-male-young', 1.0)
hedef('universal-male-young-maxmuscle-averageweight', 0.6)
hedef('universal-male-young-maxmuscle-maxweight', 0.4)
V *= 0.1  # desimetreden metreye
iskelet = json.load(open(VERI + 'rigs/default.mhskel'))
agirlik = json.load(open(VERI + 'rigs/default_weights.mhw'))['weights']
eklem = lambda ad: V[iskelet['joints'][ad]].mean(axis=0)
bas = lambda k: eklem(iskelet['bones'][k]['head'])
uc = lambda k: eklem(iskelet['bones'][k]['tail'])
birim = lambda a: a / np.linalg.norm(a)

bilek = bas('wrist.R'); on = birim(bas('finger3-1.R') - bilek)
sirt = birim(np.cross(bas('finger2-1.R') - bilek, bas('finger5-1.R') - bilek))
# Elin sırtı: tırnaklar öndeki (+z) yana bakar.
if sirt[2] + sirt[1] < 0: sirt = -sirt
sirt = birim(sirt - on * sirt.dot(on)); avuc = -sirt

def donus(merkez, eksen, aci):
    M = np.array(Matrix.Rotation(aci, 4, Vector(eksen)))
    T = np.eye(4); T[:3, 3] = merkez; Ti = np.eye(4); Ti[:3, 3] = -merkez
    return T @ M @ Ti

def pozla(ad):
    """Parmak zincirleri eklemlerinden bükülür; köşeler doğrusal derileme ile taşınır."""
    M = {}
    def zincir(kemikler, acilar, hedef_yon):
        toplam = np.eye(4)
        for k, a in zip(kemikler, acilar):
            yon = birim(uc(k) - bas(k)); eksen = birim(np.cross(yon, hedef_yon))
            toplam = toplam @ donus(bas(k), eksen, a); M[k] = toplam
    if ad == 'yumruk':
        aci = {2: (1.22, 1.5, 0.8), 3: (1.28, 1.52, 0.8), 4: (1.32, 1.52, 0.8), 5: (1.34, 1.5, 0.8)}
    else:  # tokat: parmaklar açık, hafif gergin
        aci = {2: (0.02, 0.14, 0.08), 3: (0.0, 0.14, 0.08), 4: (0.03, 0.18, 0.1), 5: (0.06, 0.2, 0.12)}
    for p, a in aci.items():
        zincir([f'finger{p}-{i}.R' for i in (1, 2, 3)], a, avuc)
    if ad == 'yumruk':  # başparmak işaret ve orta parmağın üstüne kapanır
        orta = (bas('finger2-2.R') + bas('finger3-2.R')) / 2 + avuc * 0.05
        zincir(['finger1-1.R', 'finger1-2.R', 'finger1-3.R'], (0.2, 0.55, 0.7), birim(orta - bas('finger1-2.R')))
    else:
        zincir(['finger1-1.R', 'finger1-2.R', 'finger1-3.R'], (0.08, 0.12, 0.1), avuc)
    top = np.zeros((len(V), 3)); w = np.zeros(len(V)); H = np.c_[V, np.ones(len(V))]
    for k, liste in agirlik.items():
        i = np.array([x[0] for x in liste]); a = np.array([x[1] for x in liste])
        np.add.at(top, i, (H[i] @ M.get(k, np.eye(4)).T)[:, :3] * a[:, None]); np.add.at(w, i, a)
    return np.where(w[:, None] > 0, top / np.maximum(w, 1e-9)[:, None], V), M

# ---------- gereçler ----------
def gerec(ad):
    m = bpy.data.materials.new(ad); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    return m, n, l, n['Principled BSDF']
def dugum(n, tur, **kw):
    d = n.new(tur)
    for k, v in kw.items(): setattr(d, k, v)
    return d
def mat(n, l, islem, a, b=None):
    d = dugum(n, 'ShaderNodeMath', operation=islem)
    for i, x in enumerate([a, b]):
        if x is None: continue
        if isinstance(x, (int, float)): d.inputs[i].default_value = x
        else: l.new(x, d.inputs[i])
    return d.outputs[0]

def deri():
    m, n, l, B = gerec('deri')
    tx = dugum(n, 'ShaderNodeTexImage', image=bpy.data.images.load(DERI), interpolation='Cubic')
    yer = dugum(n, 'ShaderNodeTexCoord').outputs['Object']
    def gurultu(olcek, ayrinti=3):
        d = dugum(n, 'ShaderNodeTexNoise'); d.inputs['Scale'].default_value = olcek; d.inputs['Detail'].default_value = ayrinti; l.new(yer, d.inputs['Vector']); return d.outputs['Fac']
    # alaca: kızarık ve solgun bölgeler
    rampa = dugum(n, 'ShaderNodeValToRGB'); r = rampa.color_ramp
    r.elements[0].position, r.elements[0].color = 0.35, (1.0, 0.84, 0.8, 1); r.elements[1].position, r.elements[1].color = 0.68, (1.0, 1.0, 0.97, 1)
    l.new(gurultu(55, 5), rampa.inputs['Fac'])
    kat = dugum(n, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); kat.inputs['Factor'].default_value = 1
    l.new(tx.outputs['Color'], kat.inputs['A']); l.new(rampa.outputs['Color'], kat.inputs['B'])
    boğum = dugum(n, 'ShaderNodeAttribute', attribute_name='bogum').outputs['Fac']
    tirnak = dugum(n, 'ShaderNodeAttribute', attribute_name='tirnak').outputs['Fac']
    kizil = dugum(n, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); kizil.inputs['B'].default_value = (0.9, 0.62, 0.58, 1)
    l.new(mat(n, l, 'MULTIPLY', boğum, 0.55), kizil.inputs['Factor']); l.new(kat.outputs['Result'], kizil.inputs['A'])
    ton = dugum(n, 'ShaderNodeHueSaturation'); ton.inputs['Saturation'].default_value = 1.06; ton.inputs['Value'].default_value = 0.88
    damar = dugum(n, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); damar.inputs['B'].default_value = (0.74, 0.86, 0.93, 1)
    l.new(mat(n, l, 'MULTIPLY', dugum(n, 'ShaderNodeAttribute', attribute_name='damar').outputs['Fac'], 0.9), damar.inputs['Factor']); l.new(kizil.outputs['Result'], damar.inputs['A'])
    l.new(damar.outputs['Result'], ton.inputs['Color']); l.new(ton.outputs['Color'], B.inputs['Base Color'])
    B.subsurface_method = 'RANDOM_WALK'
    B.inputs['Subsurface Weight'].default_value = 1.0; B.inputs['Subsurface Scale'].default_value = 0.0024
    B.inputs['Subsurface Radius'].default_value = (1.0, 0.45, 0.22)
    puru = mat(n, l, 'ADD', 0.44, mat(n, l, 'MULTIPLY', gurultu(300), 0.22))
    l.new(mat(n, l, 'SUBTRACT', puru, mat(n, l, 'MULTIPLY', tirnak, 0.3)), B.inputs['Roughness'])
    B.inputs['Specular IOR Level'].default_value = 0.36
    # yükseklik: gözenek + ince çizgi + boğum kırışığı + doku ayrıntısı
    vo = dugum(n, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); vo.inputs['Scale'].default_value = 650; l.new(yer, vo.inputs['Vector'])
    boy = dugum(n, 'ShaderNodeAttribute', attribute_name='boy').outputs['Fac']  # parmak ekseni boyunca metre
    kiris = mat(n, l, 'SINE', mat(n, l, 'ADD', mat(n, l, 'MULTIPLY', boy, 2100), mat(n, l, 'MULTIPLY', gurultu(160), 9)))
    kiris = mat(n, l, 'POWER', mat(n, l, 'ABSOLUTE', kiris), 0.35)
    yuk = mat(n, l, 'MULTIPLY', mat(n, l, 'MINIMUM', vo.outputs['Distance'], 0.08), 1.1)
    yuk = mat(n, l, 'ADD', yuk, mat(n, l, 'MULTIPLY', gurultu(420), 0.22))
    yuk = mat(n, l, 'ADD', yuk, mat(n, l, 'MULTIPLY', mat(n, l, 'MULTIPLY', kiris, boğum), 1.3))
    yuk = mat(n, l, 'ADD', yuk, mat(n, l, 'MULTIPLY', dugum(n, 'ShaderNodeRGBToBW').outputs['Val'], 0.0))
    bw = dugum(n, 'ShaderNodeRGBToBW'); l.new(tx.outputs['Color'], bw.inputs['Color'])
    yuk = mat(n, l, 'ADD', yuk, mat(n, l, 'MULTIPLY', bw.outputs['Val'], 0.5))
    yuk = mat(n, l, 'MULTIPLY', yuk, mat(n, l, 'SUBTRACT', 1.0, mat(n, l, 'MULTIPLY', tirnak, 0.92)))
    bump = dugum(n, 'ShaderNodeBump'); bump.inputs['Distance'].default_value = 0.0011; bump.inputs['Strength'].default_value = 0.85
    l.new(yuk, bump.inputs['Height']); l.new(bump.outputs['Normal'], B.inputs['Normal'])
    return m

def kumas(ad, renk, doku=900, kabarik=0.0006):
    m, n, l, B = gerec(ad)
    yer = dugum(n, 'ShaderNodeTexCoord').outputs['Object']
    d = dugum(n, 'ShaderNodeTexNoise'); d.inputs['Scale'].default_value = doku; l.new(yer, d.inputs['Vector'])
    w = dugum(n, 'ShaderNodeTexWave', bands_direction='DIAGONAL'); w.inputs['Scale'].default_value = doku / 3; w.inputs['Distortion'].default_value = 1.5; l.new(yer, w.inputs['Vector'])
    kar = dugum(n, 'ShaderNodeMix', data_type='RGBA'); kar.inputs['A'].default_value = (*[c * 0.7 for c in renk], 1); kar.inputs['B'].default_value = (*[c * 1.35 for c in renk], 1)
    top = mat(n, l, 'MULTIPLY', mat(n, l, 'ADD', d.outputs['Fac'], w.outputs['Fac']), 0.5)
    l.new(top, kar.inputs['Factor']); l.new(kar.outputs['Result'], B.inputs['Base Color'])
    B.inputs['Roughness'].default_value = 0.92; B.inputs['Sheen Weight'].default_value = 0.35
    b = dugum(n, 'ShaderNodeBump'); b.inputs['Distance'].default_value = kabarik; l.new(top, b.inputs['Height']); l.new(b.outputs['Normal'], B.inputs['Normal'])
    return m

def nesne(ad, kose, yuz, m, alt=0):
    ag = bpy.data.meshes.new(ad); ag.from_pydata([tuple(k) for k in kose], [], yuz); ag.update()
    for p in ag.polygons: p.use_smooth = True
    o = bpy.data.objects.new(ad, ag); bpy.context.collection.objects.link(o); o.data.materials.append(m)
    if alt: s = o.modifiers.new('alt', 'SUBSURF'); s.levels = s.render_levels = alt
    return o

def boru(ad, z0, z1, r, m, tohum=0.0, kivrim=0.004, ezik=0.84):
    """z ekseni boyunca kıvrımlı kumaş borusu; r(t) yarıçap."""
    nu, nv = 140, 150; kose, yuz = [], []
    for j in range(nv + 1):
        t = j / nv; z = z0 + (z1 - z0) * t
        for i in range(nu):
            a = 2 * math.pi * i / nu; c, s = math.cos(a), math.sin(a)
            kat = noise.noise(Vector((c * 1.6 + tohum, s * 1.6, z * 16))) + 0.5 * noise.noise(Vector((c * 3.5, s * 3.5 + tohum, z * 38)))
            rr = r(t) + kivrim * kat * min(1, t * 8)
            if t < 0.035: rr += 0.0022 * math.sin(math.pi * t / 0.035)  # kol ağzı dikişi
            kose.append((rr * c * 1.1, rr * s * ezik, z))
    for j in range(nv):
        for i in range(nu):
            a, b = j * nu + i, j * nu + (i + 1) % nu; yuz.append((a, b, b + nu, a + nu))
    return nesne(ad, kose, yuz, m)

# ---------- el ----------
def el_kur(ad, M_deri, M_kol, M_kil):
    P, M = pozla(ad)
    kol = [k for k in iskelet['bones'] if k.endswith('.R') and k.startswith(('lowerarm', 'wrist', 'finger', 'metacarpal', 'upperarm02'))]
    pay = np.zeros(len(V))
    for k in kol:
        for i, a in agirlik.get(k, []): pay[i] += a
    tut = [i for i, f in enumerate(F) if pay[f].mean() > 0.5]
    yan = birim(np.cross(sirt, -on))
    R = np.stack([yan, sirt, -on])  # yeni uzay: parmaklar −z, elin sırtı +y
    Y = (P - bilek) @ R.T
    Y[:, 0] *= 1.09; Y[:, 1] *= 1.1  # erkek eli: daha geniş ve kalın
    ekseni = birim(bas('lowerarm01.R') - bilek)
    uzaklik = (P - bilek) @ ekseni
    tut = [i for i in tut if uzaklik[F[i]].max() < 0.195]
    ekseni = Vector(ekseni @ R.T)
    idx = sorted({v for i in tut for v in F[i]}); no = {v: j for j, v in enumerate(idx)}
    o = nesne(ad, Y[idx], [[no[v] for v in F[i]] for i in tut], M_deri, 3)
    uvl = o.data.uv_layers.new()
    d = 0
    for i in tut:
        for t in FT[i]: uvl.data[d].uv = VT[t]; d += 1
    bogum = np.zeros(len(idx)); tirnak = np.zeros(len(idx)); boy = np.zeros(len(idx)); enyakin = np.full(len(idx), 1e9)
    Q = Y[idx]
    o.data.calc_loop_triangles(); nor = np.array([v.normal for v in o.data.vertices])
    donusturulmus = lambda k, p: (((M.get(k, np.eye(4)) @ np.r_[p, 1])[:3]) - bilek) @ R.T
    for p in range(1, 6):
        for i in (1, 2, 3):
            k = f'finger{p}-{i}.R'; a = donusturulmus(k, bas(k)); b = donusturulmus(k, uc(k)); ab = b - a; uz = np.linalg.norm(ab); e = ab / uz
            t = np.clip((Q - a) @ e / uz, 0, 1); yak = np.linalg.norm(Q - (a + np.outer(t, ab)), axis=1)
            sec = yak < enyakin; enyakin[sec] = yak[sec]; boy[sec] = ((Q - a) @ e)[sec]
            if i > 1 or p > 1:
                u = np.linalg.norm(Q - a, axis=1); bogum = np.maximum(bogum, np.clip(1.25 - u / 0.014, 0, 1))
            if i == 3:  # tırnak: son boğumun uç yarısı, sırt yüzü
                sirt_k = (M.get(k, np.eye(4))[:3, :3] @ (sirt if p > 1 else birim(sirt + birim(bas('finger1-1.R') - bas('finger3-1.R'))))) @ R.T
                ust = np.clip((nor @ sirt_k - 0.72) / 0.15, 0, 1)
                ucta = np.clip((((Q - a) @ e) / uz - 0.38) / 0.12, 0, 1) * (yak < 0.014)
                tirnak = np.maximum(tirnak, ust * ucta)
    # kirişler, damarlar ve boğum kemikleri: elin sırtında gerçek kabartı
    sirtta = np.clip((nor[:, 1] - 0.15) / 0.5, 0, 1); kabar = np.zeros(len(idx)); damar = np.zeros(len(idx))
    def uzak_(a, b, dalga=0.0, faz=0.0):
        ab = b - a; t = np.clip((Q - a) @ ab / ab.dot(ab), 0, 1); y = a + np.outer(t, ab)
        if dalga: y = y + np.outer(np.sin(t * 11 + faz) * dalga, [1, 0, 0])
        return np.linalg.norm((Q - y)[:, [0, 2]], axis=1), t
    kok_ = {p: donusturulmus(f'finger{p}-1.R', bas(f'finger{p}-1.R')) for p in range(2, 6)}
    for p, k_ in kok_.items():
        d_, t = uzak_(np.array([k_[0] * 0.25, k_[1], -0.004]), k_)
        kabar = np.maximum(kabar, 0.0018 * np.exp(-(d_ / 0.0032) ** 2) * np.sin(np.pi * np.clip(t, 0.05, 0.95)))
        kabar = np.maximum(kabar, 0.0028 * np.exp(-(np.linalg.norm(Q - k_, axis=1) / 0.016) ** 2))
    for i_, (p, q) in enumerate(((2, 3), (3, 4), (4, 5), (3, 2))):
        a_ = (kok_[p] + kok_[q]) / 2 * np.array([1, 1, 0.9]); b_ = np.array([(i_ - 1.5) * 0.009, a_[1], 0.06 + 0.02 * i_])
        d_, t = uzak_(a_, b_, 0.0035, i_ * 2.1); v_ = np.exp(-(d_ / 0.0022) ** 2); damar = np.maximum(damar, v_)
    damar *= sirtta
    Y_ = Q + nor * ((kabar + 0.0016 * damar) * sirtta)[:, None]
    o.data.vertices.foreach_set('co', Y_.astype(np.float32).ravel()); o.data.update()
    for isim, d_ in (('damar', damar), ('bogum', bogum), ('tirnak', tirnak), ('boy', boy)):
        oz = o.data.attributes.new(isim, 'FLOAT', 'POINT'); oz.data.foreach_set('value', d_.astype(np.float32))
    parcalar = [o]
    # kol tüyü: ön kol sırtında ve yanlarında ince kıllar
    egri = bpy.data.curves.new('kil', 'CURVE'); egri.dimensions = '3D'; egri.bevel_depth = 0.000028; egri.bevel_resolution = 0
    aday = [i for i, q in enumerate(Q) if 0.005 < q[2] < 0.25 and nor[i][1] > -0.25]
    yuzler = [f for f in o.data.polygons if all(v in set(aday) for v in f.vertices)]
    alanlar = np.cumsum([f.area for f in yuzler]).tolist()
    for _ in range(2600 if yuzler else 0):
        f = random.choices(yuzler, cum_weights=alanlar)[0]; ks = [Vector(Q[v]) for v in f.vertices]; w = [random.random() for _ in ks]
        p = sum((k * x for k, x in zip(ks, w)), Vector()) / sum(w); nr = f.normal
        yon = (nr * 0.55 + Vector((random.uniform(-.5, .5), random.uniform(-.2, .3), -0.55))).normalized(); L = random.uniform(0.002, 0.0065)
        s = egri.splines.new('POLY'); s.points.add(2)
        for j, (q, rr) in enumerate([(p, 1.0), (p + yon * L * 0.55, 0.7), (p + yon * L + Vector((0, 0, -L * 0.35)), 0.15)]):
            s.points[j].co = (*q, 1); s.points[j].radius = rr
    kil = bpy.data.objects.new('kil', egri); bpy.context.collection.objects.link(kil); egri.materials.append(M_kil); parcalar.append(kil)
    e = np.array(ekseni); izd = Q @ e; dik = np.linalg.norm(Q - np.outer(izd, e), axis=1)
    halka = (izd > 0.14) & (izd < 0.19)
    yaricap = np.percentile(dik[halka], 92); merkez = (Q[halka] - np.outer(izd[halka], e)).mean(axis=0)
    b = boru('kolagzi', 0.15, 1.25, lambda t: yaricap + 0.01 + 0.028 * min(1, t * 3), M_kol, 3.1, 0.005, 0.9)
    b.data.transform(Matrix.Translation(Vector(merkez)) @ Vector((0, 0, 1)).rotation_difference(ekseni).to_matrix().to_4x4()); parcalar.append(b)
    # değme noktası (yerel): avuç ya da boğumlar
    if ad == 'yumruk': deg = np.mean([donusturulmus(f'finger{p}-2.R', bas(f'finger{p}-2.R')) for p in (2, 3)], axis=0) + np.array([0, 0, -0.008])
    else: deg = donusturulmus('finger3-1.R', bas('finger3-1.R')) + np.array([0, -0.012, 0.005])
    return parcalar, Vector(deg)

def ayak_kur():
    once = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(AYAKKABI))
    yeni = [o for o in bpy.data.objects if o not in once]
    for o in yeni:
        if o.type == 'MESH':
            o.data.transform(o.matrix_world)
            o.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X'))  # yeniden y-yukarı
    aglar = [o for o in yeni if o.type == 'MESH']
    for o in aglar: o.parent = None; o.matrix_world = Matrix()
    K = np.array([v.co for o in aglar for v in o.data.vertices]); mn, mx = K.min(0), K.max(0); b = mx - mn; olcek = 0.29 / max(b[0], b[2])
    D = Matrix.Scale(olcek, 4) @ Matrix.Translation(-Vector((mn + mx) / 2))
    if b[0] > b[2]: D = Matrix.Rotation(math.pi / 2, 4, 'Y') @ D
    for o in aglar: o.data.transform(D)
    paca = boru('paca', 0.0, 1.1, lambda t: 0.05 + 0.04 * min(1, t * 2.6), kumas('kot', (0.035, 0.075, 0.17), 700, 0.0009), 9.0, 0.0075, 0.95)
    paca.data.transform(Matrix.Translation((0, 0.012, 0.078)) @ Matrix.Rotation(-math.pi / 2 + 0.1, 4, 'X'))
    for o in yeni:
        if o.type != 'MESH': bpy.data.objects.remove(o)
    return aglar + [paca], Vector((0, -0.02, -0.115))

# ---------- sahne ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; S.render.engine = 'CYCLES'
S.cycles.samples = 32; S.cycles.use_denoising = True; S.cycles.use_adaptive_sampling = True
S.render.film_transparent = True; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'
PX = 900 if DENEME else 2456; S.render.resolution_x = S.render.resolution_y = PX
ALAN = 1.7  # karenin değme düzleminde kapladığı kenar (m)
UZAK = 1.28
kam = bpy.data.cameras.new('k'); kam.angle = 2 * math.atan(ALAN / 2 / UZAK); k = bpy.data.objects.new('k', kam); k.location = (0, 0, UZAK); S.collection.objects.link(k); S.camera = k
dunya = bpy.data.worlds.new('d'); S.world = dunya; dunya.use_nodes = True; bg = dunya.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.16, 0.17, 0.2, 1); bg.inputs['Strength'].default_value = 1.0
def isik(yer, guc, renk, boy):
    i = bpy.data.lights.new('i', 'AREA'); i.energy = guc; i.color = renk; i.size = boy
    o = bpy.data.objects.new('i', i); o.location = yer; o.rotation_euler = (-Vector(yer)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o)
isik((-0.9, 0.9, 0.9), 22, (1.0, 0.93, 0.85), 0.5)   # ana
isik((1.1, 0.3, -0.35), 16, (0.65, 0.76, 1.0), 0.35)  # sırt ışığı
isik((0.6, -0.5, 1.0), 4, (1.0, 0.97, 0.95), 0.9)     # dolgu

M_deri = deri(); M_kol = kumas('kol', (0.018, 0.018, 0.024))
M_kil, n, l, B = gerec('kil'); B.inputs['Base Color'].default_value = (0.09, 0.05, 0.028, 1); B.inputs['Roughness'].default_value = 0.45; B.inputs['Alpha'].default_value = 0.75
os.makedirs(CIKTI, exist_ok=True)

def yonel(ileri, ust):
    ileri = Vector(ileri).normalized(); ust = Vector(ust); ust = (ust - ileri * ust.dot(ileri)).normalized()
    z = -ileri; x = ust.cross(z)
    return Matrix((x, ust, z)).transposed().to_4x4()

POZ = {
    'tokat': (yonel((0.45, 0.85, -0.28), (-0.55, 0.1, 0.8)), Vector((-0.5, -0.14, 0.14))),
    'yumruk': (yonel((0.7, 0.36, -0.6), (-0.9, 0.12, 0.42)), Vector((-0.36, -0.22, 0.28))),
    'tekme': (Matrix.Rotation(0.18, 4, 'Z') @ Matrix.Rotation(-1.3, 4, 'Y') @ Matrix.Rotation(0.12, 4, 'X'), Vector((-0.38, -0.4, 0.2))),
}
# yaklaşma kareleri (0: en uzak, son: değme) ve geri sekme
BUYUK = 1.3
ADIM = [0.06, 0.2, 0.44, 0.72, 1.0, 1.035]
bilgi = {}
for ad in ['tokat', 'yumruk', 'tekme']:
    parcalar, deg = ayak_kur() if ad == 'tekme' else el_kur(ad, M_deri, M_kol, M_kil)
    kok = bpy.data.objects.new('kok', None); S.collection.objects.link(kok)
    for p in parcalar: p.parent = kok
    Q, uzak = POZ[ad]
    son = -(Q @ deg) * BUYUK
    def konum(k):  # yay çizerek gelir
        yay = math.sin(min(k, 1) * math.pi) * 0.07
        donme = Matrix.Rotation((1 - k) * 0.55, 4, 'Z')
        return Matrix.Translation(son + uzak * (1 - k) + Vector((0, yay, 0))) @ donme @ Q @ Matrix.Scale(BUYUK, 4)
    for i, k_ in enumerate(ADIM):
        if DENEME and (i != 4 or ad == 'tekme'): continue
        # hareket bulanıklığı: önceki ve sonraki duruş anahtarlanır
        hiz = [0.05, 0.1, 0.14, 0.16, 0.05, 0.0][i]
        for kare, kk in ((0, k_ - hiz), (1, k_), (2, k_ + (hiz if i < 4 else 0))):
            kok.matrix_world = konum(kk); kok.rotation_mode = 'QUATERNION'; kok.scale = (BUYUK,) * 3
            kok.location, kok.rotation_quaternion = konum(kk).to_translation(), konum(kk).to_quaternion()
            kok.keyframe_insert('location', frame=kare); kok.keyframe_insert('rotation_quaternion', frame=kare)
        S.frame_set(1); S.render.use_motion_blur = False; S.render.motion_blur_shutter = 0.6
        S.render.filepath = f'{os.path.abspath(CIKTI)}/{ad}{i}.png'
        if os.path.exists(S.render.filepath) and not DENEME: continue
        bpy.ops.render.render(write_still=True); print('KARE', ad, i, flush=True)
    for p in parcalar + [kok]: bpy.data.objects.remove(p)
