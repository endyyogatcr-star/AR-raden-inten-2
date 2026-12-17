#!/usr/bin/env python3
"""
buat-model.py — Membuat ulang kelima model diorama Jejak Rajabasa dari nol.

Model dibangun prosedural dari primitif (tanpa file Blender), gaya miniatur
low-poly dengan warna verteks, alas pameran berlabel, dan figur Raden Inten II
sebagai node terpisah bernama "Figur Raden Inten II" (dipakai animasi.js).
Ukuran alas 2,0 x 1,24 dengan permukaan tanah di y=0,12, sama seperti model
sebelumnya agar lapisan perang.js tetap pas.

Pakai:  python3 tools/buat-model.py [folder-output]
Hasil:  01-rajabasa.glb ... 05-warisan.glb (belum dikompresi; kompres dengan
        gltf-transform optimize --compress meshopt --texture-compress webp
        --flatten false --join false --simplify false --palette false)
"""
import io, json, math, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

# ---------------------------------------------------------------- palet
def C(hexstr):
    h = hexstr.lstrip('#')
    return tuple(int(h[i:i+2], 16) / 255 for i in (0, 2, 4))

PAL = {
    'alas': C('#4a382a'), 'alasTrim': C('#c9a45c'), 'tanah': C('#8fae6b'),
    'tanahKering': C('#cbb98a'), 'pasir': C('#dcc79b'), 'jalan': C('#e3d3ae'),
    'gunung': C('#7d9b6a'), 'gunungTua': C('#5d7d52'), 'kawah': C('#6b5a48'),
    'daun1': C('#4e7d4a'), 'daun2': C('#63915a'), 'daun3': C('#7fae72'),
    'batang': C('#6b4a2f'), 'batangTua': C('#4e3620'), 'kayu': C('#8a6844'),
    'kayuTua': C('#5d4630'), 'atap': C('#a9825a'), 'atapTua': C('#8a6a44'),
    'dinding': C('#c8a878'), 'batu': C('#8d8d84'), 'air': C('#7fb3b0'),
    'kulit': C('#a06a42'), 'baju': C('#2e4a66'), 'bajuTua': C('#243c54'),
    'ikat': C('#33475c'), 'emas': C('#c9a45c'), 'merah': C('#8e2f26'),
    'perunggu': C('#a97c50'), 'plaza': C('#e8e2d2'), 'teal': C('#4e7d74'),
    'gelap': C('#2b2620'), 'putih': C('#f2ead8'), 'bunga': C('#d98a7a'),
    'bunga2': C('#e8c87a'),
}

# ---------------------------------------------------------------- geometri
class Prim:
    """Satu primitif GLB: posisi, normal, warna verteks, indeks (+UV opsional)."""
    def __init__(self, material=0):
        self.pos, self.nor, self.col, self.uv, self.idx = [], [], [], [], []
        self.material = material
    def add(self, pos, nor, col, idx, uv=None):
        base = len(self.pos)
        self.pos += [tuple(p) for p in pos]
        self.nor += [tuple(n) for n in nor]
        if isinstance(col, tuple):
            self.col += [col] * len(pos)
        else:
            self.col += [tuple(c) for c in col]
        self.uv += [tuple(u) for u in uv] if uv else [(0.0, 0.0)] * len(pos)
        self.idx += [base + i for i in idx]

def mat4(tx=0, ty=0, tz=0, rx=0, ry=0, rz=0, sx=1, sy=1, sz=1):
    cx, sxr = math.cos(rx), math.sin(rx)
    cy, syr = math.cos(ry), math.sin(ry)
    cz, szr = math.cos(rz), math.sin(rz)
    Rx = np.array([[1,0,0],[0,cx,-sxr],[0,sxr,cx]])
    Ry = np.array([[cy,0,syr],[0,1,0],[-syr,0,cy]])
    Rz = np.array([[cz,-szr,0],[szr,cz,0],[0,0,1]])
    R = Ry @ Rx @ Rz
    S = np.diag([sx, sy, sz])
    return R @ S, np.array([tx, ty, tz], dtype=float)

def xform(pos, nor, M):
    A, t = M
    P = (A @ np.array(pos, dtype=float).T).T + t
    N = (np.linalg.inv(A).T @ np.array(nor, dtype=float).T).T
    N = N / np.linalg.norm(N, axis=1, keepdims=True)
    return P.tolist(), N.tolist()

def box(w, h, d):
    x, y, z = w/2, h/2, d/2
    faces = [
        ([(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)], (0,0,1)),
        ([(x,-y,-z),(-x,-y,-z),(-x,y,-z),(x,y,-z)], (0,0,-1)),
        ([(x,-y,z),(x,-y,-z),(x,y,-z),(x,y,z)], (1,0,0)),
        ([(-x,-y,-z),(-x,-y,z),(-x,y,z),(-x,y,-z)], (-1,0,0)),
        ([(-x,y,z),(x,y,z),(x,y,-z),(-x,y,-z)], (0,1,0)),
        ([(-x,-y,-z),(x,-y,-z),(x,-y,z),(-x,-y,z)], (0,-1,0)),
    ]
    pos, nor, idx, uv = [], [], [], []
    for verts, n in faces:
        b = len(pos); pos += verts; nor += [n]*4
        uv += [(0,1),(1,1),(1,0),(0,0)]
        idx += [b, b+1, b+2, b, b+2, b+3]
    return pos, nor, idx, uv

def cylinder(r1, r2, h, seg=12, cap=True):
    pos, nor, idx, uv = [], [], [], []
    for i in range(seg + 1):
        a = i / seg * 2 * math.pi
        ca, sa = math.cos(a), math.sin(a)
        pos += [(r1*ca, -h/2, r1*sa), (r2*ca, h/2, r2*sa)]
        n = np.array([ca, (r1-r2)/h, sa]); n /= np.linalg.norm(n)
        nor += [tuple(n), tuple(n)]
        uv += [(i/seg, 1), (i/seg, 0)]
    for i in range(seg):
        b = i * 2; idx += [b, b+2, b+3, b, b+3, b+1]
    if cap:
        for sgn, r, y in ((1, r2, h/2), (-1, r1, -h/2)):
            b = len(pos); pos.append((0, y, 0)); nor.append((0, sgn, 0)); uv.append((.5, .5))
            ring = []
            for i in range(seg):
                a = i / seg * 2 * math.pi
                ring.append(len(pos))
                pos.append((r*math.cos(a), y, r*math.sin(a))); nor.append((0, sgn, 0))
                uv.append((.5 + .5*math.cos(a), .5 + .5*math.sin(a)))
            for i in range(seg):
                a, bb = ring[i], ring[(i+1) % seg]
                idx += [b, bb, a] if sgn > 0 else [b, a, bb]
    return pos, nor, idx, uv

def cone(r, h, seg=12):
    return cylinder(r, 0.001, h, seg, cap=True)

def sphere(r, w=12, h=9):
    pos, nor, idx, uv = [], [], [], []
    for j in range(h + 1):
        phi = j / h * math.pi
        for i in range(w + 1):
            th = i / w * 2 * math.pi
            p = (r*math.sin(phi)*math.cos(th), r*math.cos(phi), r*math.sin(phi)*math.sin(th))
            pos.append(p)
            n = np.array(p); ln = np.linalg.norm(n) or 1
            nor.append(tuple(n/ln)); uv.append((i/w, j/h))
    for j in range(h):
        for i in range(w):
            a = j*(w+1)+i; b = a+w+1
            idx += [a, b, a+1, a+1, b, b+1]
    return pos, nor, idx, uv

def prism(w, h, d):
    """Atap pelana: segitiga di bidang XY, memanjang di Z."""
    x, z = w/2, d/2
    A, B, Cc = (-x, 0, -z), (x, 0, -z), (0, h, -z)
    D, E, F = (-x, 0, z), (x, 0, z), (0, h, z)
    quads = [([A, Cc, F, D], None), ([Cc, B, E, F], None),
             ([B, A, D, E], (0,-1,0))]
    pos, nor, idx, uv = [], [], [], []
    for verts, n in quads:
        if n is None:
            n = tuple(np.cross(np.array(verts[1])-verts[0], np.array(verts[3])-verts[0]))
            n = tuple(np.array(n)/np.linalg.norm(n))
        b = len(pos); pos += verts; nor += [n]*4
        uv += [(0,1),(0,0),(1,0),(1,1)]
        idx += [b, b+1, b+2, b, b+2, b+3]
    for verts, n in (([A, B, Cc], (0,0,-1)), ([E, D, F], (0,0,1))):
        b = len(pos); pos += verts; nor += [n]*3
        uv += [(0,1),(1,1),(.5,0)]
        idx += [b, b+1, b+2]
    return pos, nor, idx, uv

def plane(w, d):
    x, z = w/2, d/2
    pos = [(-x,0,z),(x,0,z),(x,0,-z),(-x,0,-z)]
    return pos, [(0,1,0)]*4, [0,1,2,0,2,3], [(0,1),(1,1),(1,0),(0,0)]

def rounded_rect_points(w, d, r, seg=5):
    pts = []
    for cx, cz, a0 in ((w/2-r, d/2-r, 0), (-w/2+r, d/2-r, 90),
                       (-w/2+r, -d/2+r, 180), (w/2-r, -d/2+r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + i/seg*90)
            pts.append((cx + r*math.cos(a), cz + r*math.sin(a)))
    return pts

def extrude_shape(pts, y0, y1):
    """Ekstrusi poligon XZ dari y0 ke y1 (sisi + tutup atas/bawah kipas)."""
    pos, nor, idx, uv = [], [], [], []
    n = len(pts)
    for i in range(n):
        x0, z0 = pts[i]; x1, z1 = pts[(i+1) % n]
        edge = np.array([x1-x0, 0, z1-z0])
        nrm = np.cross(edge, [0,1,0]); ln = np.linalg.norm(nrm)
        nrm = tuple(nrm/ln) if ln else (0,0,1)
        b = len(pos)
        pos += [(x0,y0,z0),(x1,y0,z1),(x1,y1,z1),(x0,y1,z0)]
        nor += [nrm]*4; uv += [(0,1),(1,1),(1,0),(0,0)]
        idx += [b, b+1, b+2, b, b+2, b+3]
    for y, sgn in ((y1, 1), (y0, -1)):
        b = len(pos)
        pos.append((0, y, 0)); nor.append((0, sgn, 0)); uv.append((.5,.5))
        ring = []
        for (x, z) in pts:
            ring.append(len(pos)); pos.append((x, y, z))
            nor.append((0, sgn, 0)); uv.append((x/2+.5, z/1.24+.5))
        for i in range(n):
            a, bb = ring[i], ring[(i+1) % n]
            idx += [b, a, bb] if sgn > 0 else [b, bb, a]
    return pos, nor, idx, uv

class Builder:
    """Kumpulan primitif per material untuk satu node."""
    def __init__(self):
        self.prims = {}
    def _p(self, material):
        return self.prims.setdefault(material, Prim(material))
    def put(self, geo, color, M=None, material=0):
        pos, nor, idx, uv = geo
        if M is not None:
            pos, nor = xform(pos, nor, M)
        self._p(material).add(pos, nor, color, idx, uv)
    def box(self, w, h, d, color, **kw):
        self.put(box(w, h, d), color, mat4(**kw))
    def cyl(self, r1, r2, h, color, seg=12, **kw):
        self.put(cylinder(r1, r2, h, seg), color, mat4(**kw))
    def cone(self, r, h, color, seg=12, **kw):
        self.put(cone(r, h, seg), color, mat4(**kw))
    def ball(self, r, color, w=12, h=9, **kw):
        self.put(sphere(r, w, h), color, mat4(**kw))
    def limb(self, p0, p1, r0, r1, color, seg=9):
        """Silinder dari titik p0 ke p1 (lengan, kaki, batang miring)."""
        p0, p1 = np.array(p0, float), np.array(p1, float)
        d = p1 - p0; length = np.linalg.norm(d); d /= length
        up = np.array([0,1,0]) if abs(d[1]) < .95 else np.array([1,0,0])
        x = np.cross(up, d); x /= np.linalg.norm(x)
        z = np.cross(d, x)
        A = np.column_stack([x, d, z])
        pos, nor, idx, uv = cylinder(r0, r1, length, seg)
        self.put((pos, nor, idx, uv), color, (A, (p0+p1)/2))

# ---------------------------------------------------------------- tekstur
def font(size):
    for path in ('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
                 '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()

def label_png(text):
    img = Image.new('RGB', (512, 80), (23, 56, 47))
    dr = ImageDraw.Draw(img)
    dr.rectangle([4, 4, 507, 75], outline=(201, 164, 92), width=3)
    f = font(40)
    box = dr.textbbox((0, 0), text, font=f)
    dr.text(((512-box[2]+box[0])/2, (80-box[3]+box[1])/2 - 2), text,
            font=f, fill=(242, 234, 216))
    buf = io.BytesIO(); img.save(buf, 'PNG'); return buf.getvalue()

def tapis_png():
    """Motif kain tapis Lampung: belah ketupat emas di atas merah bata."""
    S = 256
    img = Image.new('RGB', (S, S), (122, 44, 34))
    dr = ImageDraw.Draw(img)
    for row in range(4):
        for col in range(4):
            cx, cy = col*64+32, row*64+32
            dr.polygon([(cx, cy-26), (cx+26, cy), (cx, cy+26), (cx-26, cy)],
                       outline=(216, 178, 106), width=4)
            dr.polygon([(cx, cy-13), (cx+13, cy), (cx, cy+13), (cx-13, cy)],
                       fill=(216, 178, 106))
            dr.ellipse([cx-4, cy-4, cx+4, cy+4], fill=(122, 44, 34))
    for y in (0, 64, 128, 192, 255):
        dr.line([(0, y), (S, y)], fill=(216, 178, 106), width=3)
    buf = io.BytesIO(); img.save(buf, 'PNG'); return buf.getvalue()

# ---------------------------------------------------------------- elemen
def alas(b, label, w=2.0, d=1.24):
    """Alas pameran berlapis + papan nama di depan. Permukaan tanah y=0,12."""
    b.put(extrude_shape(rounded_rect_points(w, d, .22), 0, .045), PAL['alas'])
    b.put(extrude_shape(rounded_rect_points(w-.05, d-.05, .2), .045, .075), PAL['alasTrim'])
    b.put(extrude_shape(rounded_rect_points(w-.1, d-.1, .18), .075, .12), PAL['alas'])
    # papan nama (material 1 = tekstur label)
    pos, nor, idx, uv = box(.72, .075, .018)
    b.put((pos, nor, idx, uv), (1, 1, 1), mat4(ty=.062, tz=d/2-.015), material=1)

def tanah(b, color, w=1.88, d=1.12, y=.128, gelombang=.012, seed=1):
    """Permukaan tanah bergelombang halus di atas alas."""
    nx, nz = 22, 14
    pos, nor, idx, uv, col = [], [], [], [], []
    rng = np.random.default_rng(seed)
    bumps = [(rng.uniform(-.8, .8), rng.uniform(-.45, .45), rng.uniform(.25, .5))
             for _ in range(7)]
    for j in range(nz + 1):
        for i in range(nx + 1):
            x = -w/2 + i/nx*w; z = -d/2 + j/nz*d
            h = sum(gelombang * math.exp(-((x-bx)**2+(z-bz)**2)/(.5*r*r))
                    for bx, bz, r in bumps)
            edge = min(i, nx-i, j, nz-j)
            h *= min(1, edge/2.5)
            pos.append((x, y+h, z)); nor.append((0, 1, 0))
            shade = .92 + min(.16, h*4)
            col.append(tuple(min(1, c*shade) for c in color))
            uv.append((i/nx, j/nz))
    for j in range(nz):
        for i in range(nx):
            a = j*(nx+1)+i; bb = a+nx+1
            idx += [a, bb, a+1, a+1, bb, bb+1]
    # normal dari beda tinggi
    P = np.array(pos).reshape(nz+1, nx+1, 3)
    for j in range(nz+1):
        for i in range(nx+1):
            dx = P[j, min(i+1, nx)] - P[j, max(i-1, 0)]
            dz = P[min(j+1, nz), i] - P[max(j-1, 0), i]
            n = np.cross(dz, dx); ln = np.linalg.norm(n) or 1
            nor[j*(nx+1)+i] = tuple(n/ln)
    b._p(0).add(pos, nor, col, idx, uv)

def pita(b, titik, lebar, color, y=.138, material=0):
    """Jalan/sungai: pita datar mengikuti kurva titik (x,z)."""
    pos, nor, idx, uv = [], [], [], []
    pts = [np.array(p, float) for p in titik]
    for i, p in enumerate(pts):
        if i == 0: arah = pts[1]-pts[0]
        elif i == len(pts)-1: arah = pts[-1]-pts[-2]
        else: arah = pts[i+1]-pts[i-1]
        arah = arah/np.linalg.norm(arah)
        tegak = np.array([-arah[1], arah[0]]) * lebar/2
        pos += [(p[0]-tegak[0], y, p[1]-tegak[1]), (p[0]+tegak[0], y, p[1]+tegak[1])]
        nor += [(0,1,0)]*2; uv += [(0, i), (1, i)]
    for i in range(len(pts)-1):
        a = i*2; idx += [a, a+2, a+1, a+1, a+2, a+3]
    b._p(material).add(pos, nor, color, idx, uv)

def pohon(b, x, z, skala=1.0, seed=0, y=.12):
    rng = np.random.default_rng(seed)
    tinggi = .34*skala
    b.limb((x, y, z), (x+rng.uniform(-.03,.03), y+tinggi, z+rng.uniform(-.03,.03)),
           .028*skala, .016*skala, PAL['batang'], seg=7)
    daun = [PAL['daun1'], PAL['daun2'], PAL['daun3']]
    for k in range(4):
        a = k/4*2*math.pi + rng.uniform(0, 1)
        r = .13*skala*(1.15 if k == 0 else .8)
        b.ball(r, daun[(seed+k) % 3], w=10, h=7,
               tx=x+math.cos(a)*.07*skala, ty=y+tinggi+.1*skala+(.05 if k == 0 else 0),
               tz=z+math.sin(a)*.07*skala, sy=.78)

def palem(b, x, z, skala=1.0, arah=0.6, y=.12):
    p0 = np.array([x, y, z], float)
    p1 = p0 + [.05*skala*math.cos(arah), .3*skala, .05*skala*math.sin(arah)]
    p2 = p1 + [.09*skala*math.cos(arah), .26*skala, .09*skala*math.sin(arah)]
    b.limb(tuple(p0), tuple(p1), .024*skala, .018*skala, PAL['batang'], seg=7)
    b.limb(tuple(p1), tuple(p2), .018*skala, .013*skala, PAL['batang'], seg=7)
    for k in range(7):
        a = k/7*2*math.pi
        ujung = p2 + [.24*skala*math.cos(a), -.1*skala, .24*skala*math.sin(a)]
        tengah = p2 + [.13*skala*math.cos(a), .05*skala, .13*skala*math.sin(a)]
        b.limb(tuple(p2), tuple(tengah), .012*skala, .008*skala, PAL['daun2'], seg=5)
        b.limb(tuple(tengah), tuple(ujung), .008*skala, .002, PAL['daun3'], seg=5)
    b.ball(.03*skala, PAL['kayuTua'], tx=p2[0], ty=p2[1]-.02, tz=p2[2])

def semak(b, x, z, skala=1.0, seed=0, y=.12):
    rng = np.random.default_rng(seed+99)
    for k in range(3):
        b.ball(.05*skala, [PAL['daun1'], PAL['daun2'], PAL['daun3']][(seed+k) % 3],
               w=8, h=6, tx=x+rng.uniform(-.04,.04), ty=y+.035*skala,
               tz=z+rng.uniform(-.04,.04), sy=.7)

def batu(b, x, z, skala=1.0, seed=0, y=.12):
    b.ball(.045*skala, PAL['batu'], w=8, h=6, tx=x, ty=y+.02*skala, tz=z,
           sx=1.25, sy=.62, ry=seed*1.3)

def rumah(b, x, z, ry=0, skala=1.0, y=.12):
    """Rumah panggung Lampung sederhana: tiang, dinding, atap pelana curam."""
    s = skala
    cosr, sinr = math.cos(ry), math.sin(ry)
    def L(dx, dy, dz):
        return (x + dx*cosr + dz*sinr, y+dy, z - dx*sinr + dz*cosr)
    for dx in (-.13, .13):
        for dz in (-.09, .09):
            p = L(dx*s, 0, dz*s)
            b.cyl(.016*s, .016*s, .16*s, PAL['kayuTua'], seg=6,
                  tx=p[0], ty=y+.08*s, tz=p[2])
    b.box(.36*s, .2*s, .27*s, PAL['dinding'], tx=x, ty=y+.26*s, tz=z, ry=ry)
    # pintu & jendela gelap di sisi depan (+Z lokal)
    for dx, w, h in ((0, .09, .15), (-.11, .07, .08), (.11, .07, .08)):
        p = L(dx*s, .24*s, .138*s)
        b.box(w*s, h*s, .012, PAL['gelap'], tx=p[0], ty=p[1], tz=p[2], ry=ry)
    # atap pelana memanjang X lokal -> prism memanjang Z, putar 90 derajat
    pos, nor, idx, uv = prism(.34*s, .17*s, .48*s)
    b.put((pos, nor, idx, uv), PAL['atap'], mat4(tx=x, ty=y+.36*s, tz=z, ry=ry+math.pi/2))
    p = L(0, .545*s, 0)
    b.box(.5*s, .025*s, .05*s, PAL['atapTua'], tx=p[0], ty=p[1], tz=p[2], ry=ry)
    # tangga depan
    for i in range(3):
        p = L(0, .05*s+i*.05*s, (.2-i*.035)*s)
        b.box(.12*s, .02*s, .07*s, PAL['kayu'], tx=p[0], ty=p[1], tz=p[2], ry=ry)

def pagar(b, x0, z0, x1, z1, tinggi=.34, y=.12, seed=0):
    """Pagar palisade: tiang runcing berderet + palang + ikatan rotan."""
    rng = np.random.default_rng(seed)
    p0, p1 = np.array([x0, z0], float), np.array([x1, z1], float)
    panjang = np.linalg.norm(p1-p0)
    n = max(2, int(panjang/.055))
    arah = (p1-p0)/panjang
    for i in range(n+1):
        p = p0 + arah*(i/n*panjang)
        h = tinggi*rng.uniform(.92, 1.05)
        b.cyl(.02, .023, h, PAL['kayu'] if i % 3 else PAL['kayuTua'], seg=7,
              tx=p[0], ty=y+h/2, tz=p[1])
        b.cone(.02, .055, PAL['kayuTua'], seg=7, tx=p[0], ty=y+h+.027, tz=p[1])
    for frac in (.35, .72):
        b.limb((x0, y+tinggi*frac, z0), (x1, y+tinggi*frac, z1),
               .014, .014, PAL['kayuTua'], seg=6)

def figur(b, tinggi=1.0, perunggu=False):
    """
    Figur Raden Inten II gaya miniatur, kaki di y=0 menghadap +Z.
    Busana: baju teluk belanga biru berkancing emas, kain tapis di pinggang
    (tekstur material 2), ikat kepala, keris terselip, sandal.
    Pose: tangan kanan di gagang keris, tangan kiri mengepal di sisi.
    """
    s = tinggi
    kulit = PAL['perunggu'] if perunggu else PAL['kulit']
    baju = PAL['perunggu'] if perunggu else PAL['baju']
    bajuTua = PAL['perunggu'] if perunggu else PAL['bajuTua']
    ikat = PAL['perunggu'] if perunggu else PAL['ikat']
    emas = PAL['perunggu'] if perunggu else PAL['emas']
    # kaki & sandal
    for sgn in (-1, 1):
        b.limb((sgn*.075*s, .5*s, 0), (sgn*.085*s, .06*s, .01*s),
               .062*s, .045*s, bajuTua, seg=10)
        b.box(.085*s, .025*s, .21*s, PAL['perunggu'] if perunggu else PAL['gelap'],
              tx=sgn*.085*s, ty=.013*s, tz=.045*s)
        b.ball(.042*s, kulit, w=9, h=7, tx=sgn*.085*s, ty=.04*s, tz=.1*s, sy=.55, sz=1.5)
    # kain tapis: rok lilit + lipatan depan
    pos, nor, idx, uv = cylinder(.155*s, .2*s, .34*s, 18, cap=False)
    b.put((pos, nor, idx, uv), (1,1,1) if not perunggu else PAL['perunggu'],
          mat4(ty=.55*s, sz=.82), material=0 if perunggu else 2)
    pos, nor, idx, uv = box(.17*s, .36*s, .02*s)
    b.put((pos, nor, idx, uv), (1,1,1) if not perunggu else PAL['perunggu'],
          mat4(ty=.53*s, tz=.145*s, rx=.06), material=0 if perunggu else 2)
    b.cyl(.16*s, .165*s, .045*s, emas, seg=18, ty=.725*s, sz=.82)
    # torso teluk belanga
    b.cyl(.145*s, .125*s, .34*s, baju, seg=16, ty=.9*s, sz=.78)
    b.ball(.145*s, baju, w=14, h=9, ty=1.06*s, sy=.62, sz=.78)
    b.cyl(.062*s, .07*s, .05*s, bajuTua, seg=12, ty=1.13*s)
    for i in range(4):  # kancing emas
        b.ball(.014*s, emas, w=7, h=6, ty=(1.05-i*.085)*s, tz=.112*s)
    # lengan: kanan menekuk ke keris, kiri lurus mengepal
    bahu_r, siku_r, tangan_r = (.155*s, 1.04*s, 0), (.21*s, .82*s, .03*s), (.1*s, .72*s, .13*s)
    bahu_l, siku_l, tangan_l = (-.155*s, 1.04*s, 0), (-.2*s, .82*s, .01*s), (-.19*s, .62*s, .05*s)
    for bahu, siku, tangan in ((bahu_r, siku_r, tangan_r), (bahu_l, siku_l, tangan_l)):
        b.ball(.062*s, baju, w=10, h=8, tx=bahu[0], ty=bahu[1], tz=bahu[2])
        b.limb(bahu, siku, .052*s, .044*s, baju, seg=10)
        b.limb(siku, tangan, .042*s, .036*s, baju, seg=10)
        b.ball(.042*s, kulit, w=9, h=7, tx=tangan[0], ty=tangan[1], tz=tangan[2], sy=1.15)
        # manset tapis di pergelangan
        arah = np.array(tangan) - np.array(siku); arah /= np.linalg.norm(arah)
        p = np.array(tangan) - arah*.055*s
        b.limb(tuple(p-arah*.02*s), tuple(p+arah*.02*s), .047*s, .047*s,
               PAL['merah'] if not perunggu else PAL['perunggu'], seg=10)
    # keris terselip di pinggang kanan, gagang di tangan kanan
    b.limb((.1*s, .72*s, .13*s), (.16*s, .66*s, .1*s), .018*s, .022*s,
           PAL['kayuTua'] if not perunggu else PAL['perunggu'], seg=7)
    b.limb((.16*s, .66*s, .1*s), (.24*s, .44*s, .02*s), .026*s, .012*s,
           emas, seg=7)
    # leher & kepala
    b.cyl(.045*s, .052*s, .09*s, kulit, seg=10, ty=1.17*s)
    b.ball(.105*s, kulit, w=16, h=12, ty=1.3*s, sy=1.12, sz=.94)
    for sgn in (-1, 1):  # telinga
        b.ball(.026*s, kulit, w=7, h=6, tx=sgn*.102*s, ty=1.29*s, sy=1.3)
    b.cone(.02*s, .055*s, kulit, seg=7, ty=1.285*s, tz=.1*s, rx=math.pi/2.3)
    if not perunggu:
        for sgn in (-1, 1):  # mata
            b.ball(.013*s, PAL['gelap'], w=7, h=6, tx=sgn*.04*s, ty=1.335*s, tz=.092*s)
        b.box(.05*s, .012*s, .01, PAL['gelap'], ty=1.235*s, tz=.095*s)  # mulut
    # ikat kepala: tudung + lilitan + simpul + ekor kain
    b.ball(.112*s, ikat, w=16, h=10, ty=1.395*s, sy=.82, sz=.96)
    b.cyl(.112*s, .115*s, .055*s, ikat, seg=16, ty=1.375*s, sz=.96)
    b.cone(.035*s, .11*s, ikat, seg=8, tx=.1*s, ty=1.45*s, rz=-.8)
    b.box(.07*s, .16*s, .018*s, ikat, tx=-.085*s, ty=1.28*s, tz=-.07*s, rz=.18, rx=-.15)
    b.ball(.02*s, emas, w=8, h=6, ty=1.405*s, tz=.105*s)

# ---------------------------------------------------------------- adegan
def adegan1():
    b = Builder()
    alas(b, 'RAJABASA'); tanah(b, PAL['tanah'], seed=3)
    # Gunung Rajabasa: kerucut berlapis dengan kawah, lereng berhutan
    cx, cz, R, H, y0 = -.46, -.2, .66, .8, .12
    rings, seg = 9, 26
    pos, nor, idx, uv, col = [], [], [], [], []
    rng = np.random.default_rng(7)
    noise = rng.uniform(-1, 1, seg)
    for j in range(rings + 1):
        t = j/rings
        r = R*(1-t)**1.15 + .02
        y = y0 + H*t - (.07 if j == rings else 0)
        for i in range(seg + 1):
            a = i/seg*2*math.pi
            rr = r*(1 + .09*noise[i % seg]*(1-t))
            pos.append((cx+rr*math.cos(a), y, cz+rr*math.sin(a)*.82))
            nor.append((math.cos(a), .8, math.sin(a)))
            c = PAL['kawah'] if j >= rings-1 else (
                PAL['gunung'] if (i+j) % 3 else PAL['gunungTua'])
            col.append(c); uv.append((i/seg, t))
    for j in range(rings):
        for i in range(seg):
            a = j*(seg+1)+i; bb = a+seg+1
            idx += [a, bb, a+1, a+1, bb, bb+1]
    b._p(0).add(pos, nor, col, idx, uv)
    for k in range(14):  # pohon di lereng
        a = rng.uniform(0, 2*math.pi); t = rng.uniform(.05, .45)
        r = R*(1-t)**1.15
        pohon(b, cx+r*math.cos(a), cz+r*math.sin(a)*.82,
              skala=rng.uniform(.45, .7), seed=20+k, y=y0+H*t-.03)
    # sungai dari kaki gunung ke depan
    pita(b, [(-.05,-.42), (.12,-.2), (.05,.05), (.22,.3), (.3,.55)],
         .09, PAL['air'], y=.14, material=3)
    # kampung di kanan
    rumah(b, .6, -.32, ry=-.25, skala=.85)
    rumah(b, .72, .02, ry=-.5, skala=.82)
    rumah(b, .45, .18, ry=.15, skala=.75)
    pita(b, [(.3,.55), (.42,.32), (.52,.12), (.58,-.12)], .07, PAL['jalan'])
    for k, (x, z) in enumerate([(-.85,.32), (-.7,.45), (.85,-.42), (.88,.3), (-.15,-.48)]):
        palem(b, x, z, skala=.8, arah=k*1.2)
    for k in range(8):
        semak(b, rng.uniform(-.9,.9), rng.uniform(-.5,.5), .8, seed=40+k)
        batu(b, rng.uniform(-.9,.9), rng.uniform(-.5,.5), .8, seed=k)
    return [('01-rajabasa', b, None)], 'RAJABASA'

def adegan2():
    b = Builder()
    # pedestal bundar berlapis
    b.cyl(.52, .56, .07, PAL['alas'], seg=36, ty=.035)
    b.cyl(.5, .52, .035, PAL['alasTrim'], seg=36, ty=.087)
    b.cyl(.44, .48, .07, PAL['alas'], seg=36, ty=.14)
    pos, nor, idx, uv = cylinder(.42, .42, .015, 36)
    b.put((pos, nor, idx, uv), (1,1,1), mat4(ty=.182), material=2)
    pos, nor, idx, uv = box(.66, .075, .018)
    b.put((pos, nor, idx, uv), (1,1,1), mat4(ty=.062, tz=.552), material=1)
    f = Builder(); figur(f, tinggi=1.42)
    return [('02-raden-inten', b, None),
            ('Figur Raden Inten II', f, (0, .19, 0))], 'RADEN INTEN II'

def adegan3():
    b = Builder()
    alas(b, 'KETIMBANG'); tanah(b, PAL['tanahKering'], seed=5, gelombang=.006)
    # jalan masuk melalui gerbang
    pita(b, [(0,.58), (0,.3), (0,.02), (0,-.3)], .17, PAL['jalan'])
    # palisade depan dengan gerbang di tengah (z=0,02), sisi miring ke belakang
    pagar(b, -.95, .02, -.17, .02, seed=1)
    pagar(b, .17, .02, .95, .02, seed=2)
    pagar(b, -.95, .02, -.95, -.5, seed=3)
    pagar(b, .95, .02, .95, -.5, seed=4)
    pagar(b, -.95, -.5, .95, -.5, seed=5)
    # gerbang: dua tiang besar, atap, pintu terbuka
    for sgn in (-1, 1):
        b.cyl(.045, .052, .52, PAL['kayuTua'], seg=10, tx=sgn*.17, ty=.38, tz=.02)
        b.cyl(.058, .058, .035, PAL['alasTrim'], seg=10, tx=sgn*.17, ty=.55, tz=.02)
        b.box(.15, .3, .025, PAL['kayu'], tx=sgn*.2, ty=.29, tz=-.06,
              ry=sgn*-.85)
    pos, nor, idx, uv = prism(.3, .13, .56)
    b.put((pos, nor, idx, uv), PAL['atap'], mat4(ty=.64, tz=.02, ry=math.pi/2))
    b.box(.58, .03, .06, PAL['atapTua'], ty=.78, tz=.02)
    # menara sudut
    for sgn in (-1, 1):
        x = sgn*.88
        for dx in (-.07, .07):
            for dz in (-.07, .07):
                b.cyl(.018, .018, .5, PAL['kayuTua'], seg=6,
                      tx=x+dx, ty=.37, tz=-.42+dz)
        b.box(.24, .16, .24, PAL['dinding'], tx=x, ty=.68, tz=-.42)
        b.cone(.21, .16, PAL['atap'], seg=4, tx=x, ty=.84, tz=-.42, ry=math.pi/4)
    # isi benteng: rumah, lumbung, pohon
    rumah(b, -.52, -.32, ry=.3, skala=.8)
    rumah(b, .55, -.3, ry=-.35, skala=.72)
    rumah(b, .05, -.42, ry=0, skala=.62)
    for k, (x, z) in enumerate([(-.8,-.15), (.8,-.12), (-.3,-.45), (.35,-.45)]):
        pohon(b, x, z, skala=.9, seed=60+k)
    for k, (x, z) in enumerate([(-.82,.38), (.84,.4), (-.6,.48), (.62,.5)]):
        palem(b, x, z, skala=.75, arah=k*1.5)
    rng = np.random.default_rng(11)
    for k in range(7):
        semak(b, rng.uniform(-.9,.9), rng.uniform(.25,.52), .7, seed=70+k)
        batu(b, rng.uniform(-.9,.9), rng.uniform(-.45,.5), .7, seed=k+3)
    return [('03-ketimbang', b, None)], 'KETIMBANG'

def adegan4():
    b = Builder()
    alas(b, 'PERJALANAN'); tanah(b, PAL['tanah'], seed=8)
    # jalur hutan berkelok
    pita(b, [(-.15,.56), (-.05,.32), (-.18,.08), (-.02,-.16), (.12,-.42)],
         .15, PAL['jalan'])
    # anak sungai di kiri
    pita(b, [(-.78,.5), (-.62,.22), (-.72,-.08), (-.55,-.4)],
         .08, PAL['air'], y=.14, material=3)
    # hutan rapat di belakang dan sisi, celah di jalur
    rng = np.random.default_rng(21)
    posisi = [(-.85,-.4), (-.55,-.45), (-.2,-.48), (.2,-.45), (.55,-.42), (.85,-.38),
              (-.88,-.05), (.88,-.02), (-.85,.3), (.86,.32), (.45,-.2), (-.45,-.18),
              (.68,.08), (-.38,.38), (.5,.42)]
    for k, (x, z) in enumerate(posisi):
        pohon(b, x, z, skala=rng.uniform(.95, 1.3), seed=80+k)
    for k, (x, z) in enumerate([(-.6,.42), (.62,-.3), (.78,.48), (-.3,-.32)]):
        palem(b, x, z, skala=.9, arah=k*1.7)
    for k in range(10):
        semak(b, rng.uniform(-.9,.9), rng.uniform(-.5,.52), .9, seed=100+k)
        batu(b, rng.uniform(-.9,.9), rng.uniform(-.5,.52), .9, seed=k+7)
    f = Builder(); figur(f, tinggi=.42)
    return [('04-perjalanan', b, None),
            ('Figur Raden Inten II', f, (-.1, .13, .34))], 'PERJALANAN'

def adegan5():
    b = Builder()
    alas(b, 'WARISAN'); tanah(b, PAL['tanah'], seed=13, gelombang=.005)
    # plaza bertingkat
    b.put(extrude_shape(rounded_rect_points(1.25, .8, .18), .12, .17), PAL['plaza'])
    b.put(extrude_shape(rounded_rect_points(1.02, .62, .15), .17, .215), PAL['putih'])
    for i in range(3):
        b.box(.44, .045, .09, PAL['plaza'], ty=.135+i*.04, tz=.46-i*.07)
    # tugu: pedestal teal + figur perunggu
    b.cyl(.17, .21, .07, PAL['teal'], seg=8, ty=.25, tz=-.05)
    b.cyl(.13, .16, .2, PAL['teal'], seg=8, ty=.385, tz=-.05)
    b.cyl(.16, .14, .04, PAL['alasTrim'], seg=8, ty=.5, tz=-.05)
    # dua daun raksasa mengapit tugu
    for sgn in (-1, 1):
        b.ball(.3, PAL['teal'], w=14, h=10, tx=sgn*.48, ty=.48, tz=-.12,
               sx=.26, sy=1.15, sz=.42, rz=sgn*-.55)
        b.limb((sgn*.34, .2, -.12), (sgn*.62, .78, -.12), .012, .006,
               PAL['alasTrim'], seg=6)
    # taman: pohon, palem, petak bunga
    for k, (x, z) in enumerate([(-.82,-.35), (.82,-.35), (-.7,.28), (.72,.3)]):
        pohon(b, x, z, skala=.95, seed=120+k)
    for k, (x, z) in enumerate([(-.9,.05), (.9,.02), (-.55,-.45), (.58,-.45)]):
        palem(b, x, z, skala=.85, arah=k*1.4)
    rng = np.random.default_rng(31)
    for k in range(26):
        sgn = -1 if k % 2 else 1
        b.ball(.022, PAL['bunga'] if k % 3 else PAL['bunga2'], w=7, h=5,
               tx=sgn*rng.uniform(.55,.88), ty=.145, tz=rng.uniform(.18,.5), sy=.7)
    for k in range(6):
        semak(b, rng.uniform(-.9,.9), rng.uniform(-.5,-.3), .8, seed=140+k)
    f = Builder(); figur(f, tinggi=.42, perunggu=True)
    return [('05-warisan', b, None),
            ('Figur Raden Inten II', f, (0, .52, -.05))], 'WARISAN'

# ---------------------------------------------------------------- penulis GLB
def tulis_glb(path, nodes, label):
    """nodes: [(nama, Builder, translasi|None)]"""
    materials = [
        {'name': 'Warna', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .92}},
        {'name': 'Label', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0},
                                                  'metallicFactor': 0, 'roughnessFactor': .8}},
        {'name': 'Tapis', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 1},
                                                  'metallicFactor': 0, 'roughnessFactor': .95}},
        {'name': 'Air', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .35},
         'alphaMode': 'BLEND', 'doubleSided': True},
    ]
    images = [label_png(label), tapis_png()]
    binbuf = bytearray(); views = []; accessors = []
    def tambah_view(data, target=None):
        while len(binbuf) % 4: binbuf.append(0)
        off = len(binbuf); binbuf.extend(data)
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: v['target'] = target
        views.append(v); return len(views)-1
    def accessor(data, comp, typ, target=None, minmax=False):
        view = tambah_view(data, target)
        count = len(data)//(struct.calcsize('<f') if comp == 5126 else 4)
        ncomp = {'SCALAR':1, 'VEC2':2, 'VEC3':3}[typ]
        a = {'bufferView': view, 'componentType': comp,
             'count': count//ncomp, 'type': typ}
        if minmax:
            arr = np.frombuffer(data, dtype='<f4').reshape(-1, ncomp)
            a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accessors.append(a); return len(accessors)-1
    meshes = []; gltf_nodes = []
    for nama, builder, translasi in nodes:
        prims = []
        for material, prim in sorted(builder.prims.items()):
            pos = np.array(prim.pos, dtype='<f4')
            nor = np.array(prim.nor, dtype='<f4')
            col = np.array(prim.col, dtype='<f4')
            uv = np.array(prim.uv, dtype='<f4')
            idx = np.array(prim.idx, dtype='<I')
            attrs = {
                'POSITION': accessor(pos.tobytes(), 5126, 'VEC3', 34962, True),
                'NORMAL': accessor(nor.tobytes(), 5126, 'VEC3', 34962),
                'COLOR_0': accessor(col.tobytes(), 5126, 'VEC3', 34962),
                'TEXCOORD_0': accessor(uv.tobytes(), 5126, 'VEC2', 34962),
            }
            prims.append({'attributes': attrs,
                          'indices': accessor(idx.tobytes(), 5125, 'SCALAR', 34963),
                          'material': material})
        meshes.append({'name': nama, 'primitives': prims})
        node = {'name': nama, 'mesh': len(meshes)-1}
        if translasi: node['translation'] = list(translasi)
        gltf_nodes.append(node)
    tex_views = [tambah_view(img) for img in images]
    gltf = {
        'asset': {'version': '2.0', 'generator': 'buat-model.py (Jejak Rajabasa)'},
        'scene': 0,
        'scenes': [{'nodes': list(range(len(gltf_nodes)))}],
        'nodes': gltf_nodes, 'meshes': meshes, 'materials': materials,
        'textures': [{'source': i} for i in range(len(images))],
        'images': [{'bufferView': v, 'mimeType': 'image/png'} for v in tex_views],
        'accessors': accessors, 'bufferViews': views,
        'buffers': [{'byteLength': len(binbuf)}],
    }
    js = json.dumps(gltf).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    while len(binbuf) % 4: binbuf.append(0)
    total = 12 + 8 + len(js) + 8 + len(binbuf)
    with open(path, 'wb') as fh:
        fh.write(struct.pack('<III', 0x46546C67, 2, total))
        fh.write(struct.pack('<II', len(js), 0x4E4F534A)); fh.write(js)
        fh.write(struct.pack('<II', len(binbuf), 0x004E4942)); fh.write(binbuf)
    tris = sum(len(p.idx)//3 for _, b, _ in nodes for p in b.prims.values())
    print(f'{os.path.basename(path)}: {total/1024:.0f} KB, {tris} segitiga')

def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/model'
    os.makedirs(out, exist_ok=True)
    for nama_file, buat in [('01-rajabasa.glb', adegan1), ('02-raden-inten.glb', adegan2),
                            ('03-ketimbang.glb', adegan3), ('04-perjalanan.glb', adegan4),
                            ('05-warisan.glb', adegan5)]:
        nodes, label = buat()
        tulis_glb(os.path.join(out, nama_file), nodes, label)

if __name__ == '__main__':
    main()
