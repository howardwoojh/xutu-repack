# 续途 3D 物件渲染脚本（Blender，无界面运行）。
# 用法：/Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/3d/render.py -- [名称 ...]
#   不带名称时渲染全部；输出 PNG 母版到 scripts/3d/out/<名称>.png（透明底，带接触阴影）。
#   渲染后执行 node scripts/3d/optimize.mjs，转成体积小的 WebP 放到 public/3d/。
# 所有物件都用同一套材质、灯光和机位，保证放在一起是同一个世界。
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')  # PNG 母版；网页用的 WebP 由 optimize.mjs 生成到 public/3d


# ---------- 颜色（sRGB 十六进制 → Blender 线性） ----------
def lin(hexstr):
    h = hexstr.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


PALETTE = {
    'blue': ('#1D6FD6', 0.42),  # 续途蓝
    'blue_d': ('#17559F', 0.45),
    'blue_l': ('#8FB8EC', 0.5),
    'sky': ('#DCEBFD', 0.55),
    'navy': ('#122F52', 0.4),
    'tyre': ('#1B2433', 0.6),
    'white': ('#FFFFFF', 0.5),
    'shell': ('#E3ECF7', 0.5),  # 大面积的浅色外壳：比纯白深一点，放在白色卡片上不会消失
    'paper': ('#F1F4F8', 0.6),
    'grey': ('#C9D3DF', 0.5),
    'glass': ('#27456E', 0.12),
    'skin': ('#F1C6A4', 0.6),  # 快递员的肤色
    'blush': ('#EFA58F', 0.7),  # 头像的腮红
    'amber': ('#F5B03E', 0.35),
    'amber_d': ('#E2932A', 0.4),
    'green': ('#3FA66B', 0.55),
    'green_d': ('#2C8A55', 0.55),
    'wood': ('#9A7350', 0.6),
    'red': ('#E5574B', 0.45),
    # 续途循环袋：按用户的包装实物，深蓝帆布
    'canvas': ('#111B52', 0.72),
    'canvas_l': ('#162361', 0.72),
    'canvas_d': ('#0A1238', 0.8),
    'denim': ('#0E1A42', 0.86),  # 包装追踪页那只袋子：比 canvas 更暗、更偏蓝，贴近实物照片的藏青
    'denim_l': ('#13214F', 0.86),
    'denim_d': ('#070D26', 0.9),
    # 押金与免押页那只袋子（pack_bag_v4）：整只一种藏青，缝线深一档
    'packnavy': ('#11235F', 0.84),
    'packnavy_d': ('#0B1440', 0.9),
    'kraft': ('#D8B88A', 0.7),
    # 兑换商品
    'steel': ('#C7D0DB', 0.22),
    'cream': ('#F4ECDD', 0.6),
    'coffee': ('#6B4A33', 0.5),
    'bamboo': ('#D9B36C', 0.55),
    'leaf': ('#59B86A', 0.6),
    'orange': ('#F28B3C', 0.5),
    # 街道场景
    'asphalt': ('#4B5463', 0.85),
    'pave': ('#CBD5E1', 0.85),
    'curb': ('#E9EEF4', 0.7),
    'lawn': ('#74C76B', 0.85),
    'water': ('#5AAAF0', 0.12),
    'solar': ('#2B4FB0', 0.2),
    'route': ('#2F86F0', 0.4),
}
MATS = {}


def M(name):
    if name in MATS:
        return MATS[name]
    hexstr, rough = PALETTE[name]
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = lin(hexstr)
    bsdf.inputs['Roughness'].default_value = rough
    if name in ('amber', 'amber_d'):
        bsdf.inputs['Metallic'].default_value = 0.35
    if name == 'steel':
        bsdf.inputs['Metallic'].default_value = 0.85
    if name == 'route':  # 路线是自发光的，在路面上最亮
        for key, val in (('Emission Color', lin(hexstr)), ('Emission Strength', 0.55)):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = val
    MATS[name] = m
    return m


# ---------- 组：一组零件一起移动、旋转、缩放 ----------
GROUP = None


class Group:
    def __init__(self, name):
        global GROUP
        self.e = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(self.e)
        self.prev = GROUP
        GROUP = self

    def place(self, loc=(0, 0, 0), rz=0, s=1, rx=0, ry=0):
        global GROUP
        self.e.location = loc
        self.e.rotation_euler = (math.radians(rx), math.radians(ry), math.radians(rz))
        self.e.scale = (s, s, s)
        GROUP = self.prev
        return self


def _finish(ob, mat, name):
    ob.name = name
    ob.data.materials.append(M(mat))
    for p in ob.data.polygons:
        p.use_smooth = True
    if GROUP:
        ob.parent = GROUP.e
    return ob


def rbox(sx, sy, sz, loc, mat, bevel=0.06, seg=5, rot=(0, 0, 0), soft=0, name='box'):
    """圆角方块。soft>0 时再做细分，得到软包的鼓胀感。"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=[math.radians(a) for a in rot])
    ob = bpy.context.active_object
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = ob.modifiers.new('bevel', 'BEVEL')
    b.width = min(bevel, min(sx, sy, sz) * 0.48)
    b.segments = seg
    b.limit_method = 'ANGLE'
    if soft:
        s = ob.modifiers.new('sub', 'SUBSURF')
        s.levels = soft
        s.render_levels = soft
    else:
        ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
    return _finish(ob, mat, name)


def cyl(r, depth, loc, mat, rot=(0, 0, 0), bevel=0.03, verts=64, name='cyl'):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=[math.radians(a) for a in rot])
    ob = bpy.context.active_object
    b = ob.modifiers.new('bevel', 'BEVEL')
    b.width = min(bevel, depth * 0.45, r * 0.45)
    b.segments = 4
    b.limit_method = 'ANGLE'
    ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
    return _finish(ob, mat, name)


def ball(r, loc, mat, scale=(1, 1, 1), name='ball'):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=loc)
    ob = bpy.context.active_object
    ob.scale = scale
    return _finish(ob, mat, name)


def cone(r, depth, loc, mat, rot=(0, 0, 0), name='cone', r2=0.02):
    bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=r, radius2=r2, depth=depth, location=loc, rotation=[math.radians(a) for a in rot])
    return _finish(bpy.context.active_object, mat, name)


def _mesh(verts, faces, mat, bevel, name, seg=4):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if bevel:
        b = ob.modifiers.new('bevel', 'BEVEL')
        b.width = bevel
        b.segments = seg
        b.limit_method = 'ANGLE'
        ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
    return _finish(ob, mat, name)


def wedge(x0, x1, yb, yt, z0, z1, mat, bevel=0.05, name='wedge'):
    """上下进深不同的方块：yb=(前, 后) 是底面的 y 范围，yt 是顶面的。"""
    v = [(x0, yb[0], z0), (x1, yb[0], z0), (x1, yb[1], z0), (x0, yb[1], z0), (x0, yt[0], z1), (x1, yt[0], z1), (x1, yt[1], z1), (x0, yt[1], z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return _mesh(v, f, mat, bevel, name)


def prism(pts, axis, a, b, mat, bevel=0.015, name='prism'):
    """把一个多边形沿 axis（'x' 或 'y'）从 a 拉伸到 b。pts 是垂直于该轴的平面上的 (u, z)。"""
    n = len(pts)
    at = (lambda u, z, t: (t, u, z)) if axis == 'x' else (lambda u, z, t: (u, t, z))
    v = [at(u, z, a) for u, z in pts] + [at(u, z, b) for u, z in pts]
    f = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return _mesh(v, f, mat, bevel, name, seg=2)


# 固定的二维码样式（7×7，不是可扫描的真码）
QR = ['1110111', '1010101', '1110111', '0001000', '1110101', '1010010', '1110111']


def qr(cx, y, cz, size, mat='navy', depth=0.02):
    """在 y 平面上贴一块二维码样式，朝向 -Y。"""
    cell = size / 7
    for r, row in enumerate(QR):
        for c, v in enumerate(row):
            if v == '1':
                rbox(cell * 0.92, depth, cell * 0.92, (cx + (c - 3) * cell, y, cz + (3 - r) * cell), mat, bevel=cell * 0.12, seg=2, name='qr')


# ---------- 物件 ----------
def box():
    """循环箱：硬质箱体、盖子、卡扣、侧面提手。"""
    rbox(1.7, 1.3, 1.02, (0, 0, 0.51), 'blue', bevel=0.1, name='box-body')
    rbox(1.8, 1.4, 0.26, (0, 0, 1.13), 'blue_l', bevel=0.09, name='box-lid')
    rbox(0.34, 0.07, 0.34, (0, -0.7, 0.98), 'white', bevel=0.05, name='box-latch')
    rbox(0.05, 0.5, 0.15, (0.855, 0, 0.66), 'navy', bevel=0.04, name='box-handle')
    rbox(0.5, 0.03, 0.36, (-0.45, -0.655, 0.45), 'white', bevel=0.05, name='box-label')
    for i in range(3):
        rbox(0.34 - i * 0.07, 0.035, 0.035, (-0.45 - i * 0.035, -0.67, 0.53 - i * 0.08), 'grey', bevel=0.012, seg=2, name='box-line')


def pack_label(lx, F, lz, k=1.0):
    """包装正面的白色标签：左侧蓝条、品牌块、二维码、说明文字。F 是正面所在的 y，k 是整体缩放。"""
    rbox(0.42 * k, 0.02, 0.58 * k, (lx, F - 0.008, lz), 'white', bevel=0.035 * k, name='label')
    rbox(0.03 * k, 0.024, 0.5 * k, (lx - 0.165 * k, F - 0.01, lz), 'blue', bevel=0.01 * k, seg=2, name='label-bar')
    rbox(0.1 * k, 0.024, 0.05 * k, (lx - 0.075 * k, F - 0.01, lz + 0.215 * k), 'navy', bevel=0.01 * k, seg=2, name='label-brand')
    for i in range(2):
        rbox(0.12 * k, 0.024, 0.016 * k, (lx + 0.105 * k, F - 0.01, lz + (0.228 - i * 0.03) * k), 'grey', bevel=0.005 * k, seg=1, name='label-line')
    qr(lx + 0.03 * k, F - 0.02, lz + 0.01 * k, 0.25 * k, depth=0.012)
    for i in range(2):
        rbox((0.25 - i * 0.07) * k, 0.024, 0.016 * k, (lx + (0.03 - i * 0.035) * k, F - 0.01, lz - (0.19 + i * 0.03) * k), 'grey', bevel=0.005 * k, seg=1, name='label-line')


def pack_bag_v4():
    """用户的翻盖循环袋，押金与免押页用的一版。前几版用户都说奇怪：v2 是硬邦邦的方盒加一块盖板，v3 鼓得像信箱。
    这一版照着实物照片从头建：袋身是一整张放样出来的软面（下面有进深、往袋口收成一道折边，正面中间微微鼓出，
    两个侧面往里凹成风琴褶），翻盖是一层薄布从背面绕过袋口搭到正面、和袋身一样宽，下面露出一个小三角扣。
    整只袋子只用一种藏青色，形状靠明暗来读。底面在 z=0，正面朝 -Y。"""
    W, H, F, B = 0.8, 2.2, -0.3, 0.3  # 半宽、高、正面和背面（底部）的 y
    top = 0.1  # 袋口的进深
    fz = H - 0.43  # 翻盖下沿
    e = 0.07  # 转角的支撑线离转角多远：越小转角越利
    xs = [-W + e, -W * 0.5, 0.0, W * 0.5, W - e]

    def ring(z):
        t = z / H
        back = B - (B - F - top) * t ** 1.2  # 背面往袋口收；指数大于 1，袋子下半截更饱满
        belly = 0.05 * math.sin(math.pi * min(t / 0.78, 1.0))  # 正面中间微微鼓出，到翻盖下面收平
        pinch = 0.03 + 0.17 * min(t / 0.8, 1.0)  # 侧面中线往里凹，越往上凹得越深
        d = back - F
        ss = [0.08, 0.3, 0.5, 0.7, 0.92]
        vee = lambda q: max(0.0, 1 - abs(2 * q - 1) / 0.84)  # 侧面的 V 形风琴褶：中线最深，靠近前后两条边为 0
        front = [(x, F - belly * math.cos(math.pi * x / (2 * W)), z) for x in xs]
        right = [(W - pinch * vee(q), F + q * d, z) for q in ss]
        rear = [(x, back, z) for x in reversed(xs)]
        left = [(-W + pinch * vee(q), F + q * d, z) for q in reversed(ss)]
        return front + right + rear + left

    levels = [0, 0.05, 0.32, 0.72, 1.12, 1.5, fz, H - 0.2, H - 0.03, H]
    n = len(ring(0))
    verts = [v for z in levels for v in ring(z)]
    faces = [tuple(reversed(range(n))), tuple(range(n * (len(levels) - 1), n * len(levels)))]
    for i in range(len(levels) - 1):
        for j in range(n):
            a, b2 = i * n + j, i * n + (j + 1) % n
            faces.append((a, b2, b2 + n, a + n))
    body = _mesh(verts, faces, 'packnavy', 0, 'bag-body')
    sub = body.modifiers.new('sub', 'SUBSURF')
    sub.levels = sub.render_levels = 2

    # 翻盖：一层薄布，从正面的 fz 往上，绕过袋口，在背面搭下去一小段。沿 x 拉伸，两侧只比袋身宽出一点点
    th, gap = 0.028, 0.003
    yc, zc = F + top / 2, H - top / 2 + 0.012
    ro, ri = top / 2 + gap + th, top / 2 + gap
    arc = lambda r, k: (yc - r * math.cos(math.pi * k / 10), zc + r * math.sin(math.pi * k / 10))
    outer = [(yc - ro, fz)] + [arc(ro, k) for k in range(11)] + [(yc + ro, H - 0.36)]
    inner = [(yc + ri, H - 0.36)] + [arc(ri, k) for k in range(10, -1, -1)] + [(yc - ri, fz)]
    prism(outer + inner, 'x', -W - 0.014, W + 0.014, 'packnavy', bevel=0.008, name='bag-flap')
    rbox(W * 2 - 0.05, 0.008, 0.012, (0, yc - ro - 0.001, fz + 0.065), 'packnavy_d', bevel=0.003, seg=1, name='bag-stitch')
    # 三角扣：从翻盖下面伸出来，上平下尖
    prism([(-0.14, fz + 0.04), (0.14, fz + 0.04), (0.13, fz - 0.06), (0.03, fz - 0.2), (-0.03, fz - 0.2), (-0.13, fz - 0.06)], 'y', F - 0.026, F + 0.004, 'packnavy', bevel=0.01, name='bag-tab')
    # 正面两侧各一道竖缝线
    for x in (-W + 0.06, W - 0.06):
        rbox(0.009, 0.012, fz - 0.16, (x, F - 0.006, (fz - 0.16) / 2 + 0.08), 'packnavy_d', bevel=0.003, seg=1, name='bag-seam')
    pack_label(W - 0.27, F - 0.018, 0.37, k=0.72)


def pack_box():
    """续途循环箱：和循环袋同一套设计——深蓝帆布箱体、翻盖折到正面、三角扣、右下角白色二维码标签、侧面织带提手。"""
    W, D, H, F = 0.86, 0.64, 1.16, -0.64
    rbox(W * 2, D * 2, H, (0, 0, H / 2), 'canvas', bevel=0.07, name='box-body')
    # 箱盖和折到正面的翻盖
    rbox(W * 2 + 0.05, D * 2 + 0.05, 0.14, (0, 0, H + 0.02), 'canvas_l', bevel=0.055, name='box-lid')
    rbox(W * 2 + 0.05, 0.07, 0.4, (0, F - 0.012, H - 0.15), 'canvas_l', bevel=0.03, name='box-flap')
    rbox(W * 2 - 0.08, 0.012, 0.016, (0, F - 0.05, H - 0.3), 'canvas_d', bevel=0.004, seg=1, name='box-stitch')
    prism([(-0.17, H - 0.28), (0.17, H - 0.28), (0.17, H - 0.43), (0, H - 0.61), (-0.17, H - 0.43)], 'y', F - 0.04, F + 0.01, 'canvas_l', bevel=0.014, name='box-tab')
    for x in (-W + 0.07, W - 0.07):
        rbox(0.012, 0.012, H - 0.5, (x, F - 0.002, (H - 0.4) / 2), 'canvas_d', bevel=0.004, seg=1, name='box-seam')
    # 侧面织带提手
    for x in (W, -W):
        sx = 1 if x > 0 else -1
        rbox(0.035, 0.56, 0.11, (x + sx * 0.012, 0, H * 0.58), 'canvas_d', bevel=0.012, seg=2, name='box-handle')
        for y in (-0.24, 0.24):
            rbox(0.04, 0.09, 0.15, (x + sx * 0.012, y, H * 0.58), 'canvas_l', bevel=0.012, seg=2, name='box-handle-end')
    pack_label(W - 0.31, F, 0.38)


def van():
    """配送车：车头朝 +X。"""
    rbox(3.3, 1.3, 0.2, (0, 0, 0.44), 'navy', bevel=0.06, name='van-chassis')
    rbox(2.1, 1.42, 1.5, (-0.56, 0, 1.28), 'shell', bevel=0.14, name='van-cargo')
    rbox(1.06, 1.36, 1.06, (1.08, 0, 1.06), 'blue', bevel=0.22, name='van-cab')
    rbox(0.07, 1.08, 0.5, (1.6, 0, 1.22), 'glass', bevel=0.03, name='van-windshield')
    rbox(0.5, 0.06, 0.46, (1.14, -0.675, 1.23), 'glass', bevel=0.03, name='van-window')
    rbox(0.14, 1.34, 0.18, (1.63, 0, 0.56), 'grey', bevel=0.05, name='van-bumper')
    for y in (-0.44, 0.44):
        rbox(0.06, 0.24, 0.13, (1.615, y, 0.82), 'amber', bevel=0.03, name='van-light')
    rbox(1.9, 0.03, 0.2, (-0.56, -0.715, 0.86), 'blue', bevel=0.02, name='van-stripe')
    rbox(0.52, 0.03, 0.52, (-0.56, -0.715, 1.5), 'blue', bevel=0.1, name='van-mark')
    rbox(0.3, 0.035, 0.1, (-0.56, -0.72, 1.56), 'white', bevel=0.04, name='van-mark-a')
    rbox(0.3, 0.035, 0.1, (-0.56, -0.72, 1.4), 'sky', bevel=0.04, name='van-mark-b')
    for x in (-1.0, 1.0):
        for y in (-0.6, 0.6):
            cyl(0.36, 0.26, (x, y, 0.36), 'tyre', rot=(90, 0, 0), bevel=0.07, name='van-tyre')
            cyl(0.17, 0.29, (x, y, 0.36), 'grey', rot=(90, 0, 0), bevel=0.03, name='van-hub')


def truck():
    """厢式大货车：蓝色车厢和驾驶室，车头朝 +X。快递公司端的主视觉。"""
    rbox(5.5, 1.5, 0.26, (0.05, 0, 0.62), 'navy', bevel=0.06, name='truck-chassis')
    # 车厢
    rbox(3.7, 1.86, 2.1, (-0.95, 0, 1.92), 'blue', bevel=0.11, name='truck-cargo')
    rbox(3.72, 1.88, 0.34, (-0.95, 0, 0.9), 'navy', bevel=0.06, name='truck-skirt')
    rbox(3.5, 0.03, 0.14, (-0.95, -0.94, 1.22), 'white', bevel=0.02, name='truck-stripe')
    # 车厢侧面的品牌块：白底圆角方块里两道蓝条
    rbox(0.92, 0.03, 0.92, (-1.55, -0.94, 2.08), 'white', bevel=0.2, name='truck-mark')
    rbox(0.52, 0.035, 0.16, (-1.55, -0.95, 2.22), 'blue', bevel=0.06, name='truck-mark-a')
    rbox(0.52, 0.035, 0.16, (-1.55, -0.95, 1.94), 'blue_l', bevel=0.06, name='truck-mark-b')
    for i in range(3):
        rbox(0.9 - i * 0.22, 0.03, 0.09, (-0.2 + i * 0.11, -0.94, 2.3 - i * 0.22), 'blue_l', bevel=0.035, name='truck-line')
    # 后门
    rbox(0.04, 1.6, 1.8, (-2.81, 0, 1.92), 'blue_d', bevel=0.03, name='truck-door')
    rbox(0.05, 0.05, 1.8, (-2.83, 0, 1.92), 'navy', bevel=0.01, seg=1, name='truck-door-gap')
    # 驾驶室和导流罩
    rbox(1.62, 1.74, 1.56, (1.86, 0, 1.5), 'blue', bevel=0.24, name='truck-cab')
    rbox(1.2, 1.6, 0.62, (1.5, 0, 2.42), 'blue_l', bevel=0.2, name='truck-fairing')
    rbox(0.08, 1.4, 0.66, (2.66, 0, 1.78), 'glass', bevel=0.04, name='truck-windshield')
    rbox(0.72, 0.06, 0.58, (2.0, -0.875, 1.8), 'glass', bevel=0.05, name='truck-window')
    rbox(0.3, 0.04, 0.07, (1.62, -0.88, 1.36), 'white', bevel=0.02, name='truck-handle')
    rbox(0.12, 0.1, 0.3, (2.5, -0.98, 1.74), 'navy', bevel=0.03, name='truck-mirror')
    rbox(0.1, 1.2, 0.3, (2.68, 0, 1.12), 'navy', bevel=0.04, name='truck-grille')
    rbox(0.2, 1.78, 0.24, (2.66, 0, 0.74), 'grey', bevel=0.07, name='truck-bumper')
    for y in (-0.62, 0.62):
        rbox(0.07, 0.3, 0.16, (2.7, y, 1.12), 'amber', bevel=0.04, name='truck-light')
    # 车轮：前一轴，后两轴
    for x in (1.8, -1.2, -2.2):
        for y in (-0.72, 0.72):
            cyl(0.48, 0.34, (x, y, 0.48), 'tyre', rot=(90, 0, 0), bevel=0.09, name='truck-tyre')
            cyl(0.23, 0.37, (x, y, 0.48), 'grey', rot=(90, 0, 0), bevel=0.04, name='truck-hub')
    for x in (1.8, -1.7):
        rbox(1.3 if x > 0 else 2.3, 1.9, 0.1, (x, 0, 1.02), 'navy', bevel=0.04, name='truck-arch')


def truck_v2():
    """厢式货车第二版（快递公司端任务页的侧面大图）：用户说第一版要再调整。
    比例照着真实的中型厢式货车来：平头驾驶室、长车厢、大梁露在外面、后轮单轴、车尾有尾板；颜色还是续途蓝。车头朝 +X。"""
    Y = 1.0  # 车厢半宽
    # 大梁、油箱、工具箱
    rbox(6.5, 0.9, 0.2, (-0.15, 0, 0.78), 'navy', bevel=0.05, name='truck-frame')
    cyl(0.25, 0.95, (0.35, -0.72, 0.62), 'steel', rot=(0, 90, 0), bevel=0.06, name='truck-tank')
    for x in (0.02, 0.68):
        rbox(0.06, 0.56, 0.56, (x, -0.72, 0.62), 'navy', bevel=0.02, seg=2, name='truck-tank-strap')
    rbox(0.62, 0.42, 0.4, (-0.62, -0.74, 0.6), 'navy', bevel=0.06, name='truck-toolbox')
    rbox(0.5, 0.03, 0.05, (-0.62, -0.955, 0.68), 'grey', bevel=0.015, seg=2, name='truck-toolbox-handle')

    # 车厢：x 从 -3.35 到 1.2，底面 z=0.92，高 2.36
    X0, X1, Z0, Z1 = -3.35, 1.2, 0.92, 3.28
    L, cx, cz = X1 - X0, (X0 + X1) / 2, (Z0 + Z1) / 2
    rbox(L, Y * 2, Z1 - Z0, (cx, 0, cz), 'blue', bevel=0.07, name='truck-cargo')
    # 上下边梁和四角立柱，把车厢框出来
    rbox(L + 0.04, Y * 2 + 0.04, 0.13, (cx, 0, Z1 - 0.04), 'blue_d', bevel=0.04, name='truck-rail-top')
    rbox(L + 0.04, Y * 2 + 0.04, 0.2, (cx, 0, Z0 + 0.06), 'navy', bevel=0.05, name='truck-rail-bottom')
    for x in (X0 + 0.05, X1 - 0.05):
        rbox(0.14, Y * 2 + 0.04, Z1 - Z0 - 0.1, (x, 0, cz), 'blue_d', bevel=0.04, name='truck-post')
    # 侧板的竖向拼缝
    for i in range(1, 5):
        rbox(0.022, 0.02, Z1 - Z0 - 0.5, (X0 + L * i / 5, -Y - 0.004, cz + 0.03), 'blue_d', bevel=0.006, seg=1, name='truck-seam')
    # 品牌块和速度线
    rbox(1.0, 0.03, 1.0, (-2.3, -Y - 0.012, 2.25), 'white', bevel=0.22, name='truck-mark')
    rbox(0.56, 0.035, 0.17, (-2.3, -Y - 0.022, 2.4), 'blue', bevel=0.06, name='truck-mark-a')
    rbox(0.56, 0.035, 0.17, (-2.3, -Y - 0.022, 2.1), 'blue_l', bevel=0.06, name='truck-mark-b')
    for i in range(3):
        rbox(1.1 - i * 0.26, 0.03, 0.09, (-0.55 + i * 0.13, -Y - 0.012, 2.5 - i * 0.25), 'blue_l', bevel=0.035, name='truck-line')
    rbox(L - 0.5, 0.03, 0.09, (cx, -Y - 0.012, Z0 + 0.36), 'white', bevel=0.03, name='truck-stripe')
    # 侧面的示廓灯
    for x in (X0 + 0.5, cx, X1 - 0.5):
        rbox(0.14, 0.03, 0.06, (x, -Y - 0.03, Z0 + 0.06), 'amber', bevel=0.02, seg=2, name='truck-marker')
    # 车尾：两扇门、收起的尾板、尾灯
    rbox(0.04, Y * 2 - 0.3, Z1 - Z0 - 0.4, (X0 - 0.01, 0, cz + 0.02), 'blue_d', bevel=0.02, name='truck-door')
    rbox(0.07, Y * 2 - 0.1, 1.15, (X0 - 0.09, 0, Z0 + 0.5), 'steel', bevel=0.025, name='truck-liftgate')
    rbox(0.16, Y * 2, 0.14, (X0 - 0.02, 0, 0.62), 'navy', bevel=0.04, name='truck-rear-bar')
    for y in (-0.8, 0.8):
        rbox(0.05, 0.2, 0.12, (X0 - 0.1, y, 0.62), 'red', bevel=0.03, name='truck-tail-light')

    # 驾驶室：平头，前脸略向后倾。侧面轮廓沿 y 拉伸
    C0, C1 = 1.42, 3.08
    cab = [(C0, 0.72), (C1, 0.72), (C1 + 0.03, 1.5), (C1 - 0.2, 2.6), (C0, 2.6)]
    prism(cab, 'y', -0.96, 0.96, 'blue', bevel=0.11, name='truck-cab')
    # 导流罩：从驾驶室顶往车厢顶抬起
    prism([(C0 - 0.06, 2.58), (C1 - 0.5, 2.58), (C0 + 0.25, 3.12), (C0 - 0.06, 3.12)], 'y', -0.88, 0.88, 'blue_l', bevel=0.09, name='truck-fairing')
    # 侧窗、车门缝、把手、踏板
    prism([(1.92, 1.62), (2.98, 1.62), (2.83, 2.38), (1.92, 2.38)], 'y', -0.985, -0.95, 'glass', bevel=0.03, name='truck-window')
    rbox(0.02, 0.02, 1.5, (1.78, -0.965, 1.62), 'blue_d', bevel=0.006, seg=1, name='truck-door-gap')
    rbox(1.2, 0.02, 0.02, (2.38, -0.965, 0.9), 'blue_d', bevel=0.006, seg=1, name='truck-door-gap')
    rbox(0.26, 0.04, 0.07, (1.98, -0.98, 1.42), 'white', bevel=0.02, name='truck-handle')
    # 后视镜
    rbox(0.05, 0.05, 0.5, (2.86, -1.06, 2.02), 'navy', bevel=0.015, seg=2, name='truck-mirror-arm')
    rbox(0.1, 0.09, 0.4, (2.9, -1.11, 2.06), 'navy', bevel=0.03, name='truck-mirror')
    # 前脸：挡风玻璃、格栅、大灯、保险杠
    rbox(0.06, 1.64, 0.82, (C1 - 0.1, 0, 2.02), 'glass', bevel=0.03, rot=(0, -10.5, 0), name='truck-windshield')
    rbox(0.07, 1.3, 0.34, (C1 + 0.01, 0, 1.3), 'navy', bevel=0.03, name='truck-grille')
    for y in (-0.76, 0.76):
        rbox(0.07, 0.26, 0.2, (C1 + 0.01, y, 1.02), 'amber', bevel=0.04, name='truck-light')
    rbox(0.22, 1.98, 0.26, (C1 - 0.02, 0, 0.66), 'grey', bevel=0.08, name='truck-bumper')

    # 车轮：前后各一轴，后轮外面套挡泥板
    for x in (2.25, -2.0):
        for y in (-0.8, 0.8):
            cyl(0.54, 0.36, (x, y, 0.54), 'tyre', rot=(90, 0, 0), bevel=0.1, name='truck-tyre')
            cyl(0.3, 0.39, (x, y, 0.54), 'grey', rot=(90, 0, 0), bevel=0.04, name='truck-rim')
            cyl(0.1, 0.42, (x, y, 0.54), 'steel', rot=(90, 0, 0), bevel=0.02, name='truck-hub')
    rbox(0.04, 0.42, 0.44, (-2.74, -0.78, 0.66), 'tyre', bevel=0.015, seg=2, name='truck-mudflap')
    # 前轮拱：贴在驾驶室侧面的一块深色半圆，只画车身范围内的那一段
    arch = [(2.25 + 0.72 * math.cos(math.radians(a)), 0.54 + 0.72 * math.sin(math.radians(a))) for a in range(15, 166, 10)]
    prism(arch, 'y', -0.972, -0.9, 'navy', bevel=0.012, name='truck-arch')


def truck_open():
    """开着后门装货的厢式大货车：车厢是空心的，能看到里面码好的包裹；尾板放下。车头朝 +X，车尾在 x=-2.8。"""
    rbox(5.5, 1.5, 0.26, (0.05, 0, 0.62), 'navy', bevel=0.06, name='truck-chassis')
    # 车厢：底板、顶、两侧、前壁，里面衬一层浅色
    X0, X1, Y, Z0, Z1 = -2.8, 0.9, 0.93, 0.95, 2.97
    L, cx = X1 - X0, (X0 + X1) / 2
    rbox(L, Y * 2, 0.16, (cx, 0, Z0 - 0.08), 'grey', bevel=0.03, name='cargo-floor')
    rbox(L, Y * 2, 0.09, (cx, 0, Z1 - 0.045), 'blue', bevel=0.04, name='cargo-roof')
    rbox(0.09, Y * 2, Z1 - Z0, (X1 - 0.045, 0, (Z0 + Z1) / 2), 'blue', bevel=0.04, name='cargo-front')
    rbox(0.02, Y * 2 - 0.2, Z1 - Z0 - 0.12, (X1 - 0.1, 0, (Z0 + Z1) / 2), 'sky', bevel=0.005, seg=1, name='cargo-front-liner')
    for sy in (-1, 1):
        rbox(L, 0.09, Z1 - Z0, (cx, sy * (Y - 0.045), (Z0 + Z1) / 2), 'blue', bevel=0.04, name='cargo-wall')
        rbox(L - 0.12, 0.02, Z1 - Z0 - 0.12, (cx, sy * (Y - 0.1), (Z0 + Z1) / 2), 'sky', bevel=0.005, seg=1, name='cargo-liner')
        rbox(0.1, 0.1, Z1 - Z0 + 0.04, (X0 + 0.03, sy * (Y - 0.04), (Z0 + Z1) / 2), 'blue_d', bevel=0.03, name='cargo-post')
    rbox(0.1, Y * 2, 0.12, (X0 + 0.03, 0, Z1 - 0.05), 'blue_d', bevel=0.03, name='cargo-lintel')
    rbox(L - 0.1, 0.02, Z1 - Z0 - 0.3, (cx, 0, Z1 - 0.1), 'sky', bevel=0.005, seg=1, rot=(90, 0, 0), name='cargo-roof-liner')
    rbox(L + 0.02, Y * 2 + 0.02, 0.3, (cx, 0, 0.9 - 0.16), 'navy', bevel=0.06, name='truck-skirt')
    # 侧面的腰线和品牌块（朝 -Y 的那一侧）
    rbox(L - 0.2, 0.03, 0.14, (cx, -Y - 0.008, 1.3), 'white', bevel=0.02, name='truck-stripe')
    rbox(0.9, 0.03, 0.9, (-0.6, -Y - 0.008, 2.1), 'white', bevel=0.2, name='truck-mark')
    rbox(0.5, 0.035, 0.16, (-0.6, -Y - 0.016, 2.24), 'blue', bevel=0.06, name='truck-mark-a')
    rbox(0.5, 0.035, 0.16, (-0.6, -Y - 0.016, 1.96), 'blue_l', bevel=0.06, name='truck-mark-b')
    # 两扇后门向外打开
    phi = math.radians(112)
    for sy in (-1, 1):
        dx, dy = -math.sin(phi), -sy * math.cos(phi)
        hx, hy = X0, sy * Y
        ang = math.degrees(math.atan2(dy, dx))
        rbox(Y, 0.06, Z1 - Z0, (hx + dx * Y / 2, hy + dy * Y / 2, (Z0 + Z1) / 2), 'blue', bevel=0.025, rot=(0, 0, ang), name='cargo-door')
        rbox(Y - 0.16, 0.075, Z1 - Z0 - 0.2, (hx + dx * Y / 2, hy + dy * Y / 2, (Z0 + Z1) / 2), 'blue_l', bevel=0.02, rot=(0, 0, ang), name='cargo-door-panel')
    # 放下的尾板
    rl, rh = 1.75, Z0 - 0.06
    rbox(math.hypot(rl, rh), Y * 2 - 0.3, 0.08, (X0 - rl / 2, 0, rh / 2 + 0.04), 'grey', bevel=0.02, rot=(0, -math.degrees(math.atan2(rh, rl)), 0), name='ramp')
    # 车厢里码好的包裹
    for x, y, z, w, d, h, mat in (
        (-2.2, -0.42, 0, 0.8, 0.8, 0.74, 'kraft'), (-2.2, 0.44, 0, 0.74, 0.76, 0.6, 'kraft'),
        (-2.22, -0.4, 0.74, 0.7, 0.72, 0.56, 'cream'), (-2.2, 0.46, 0.6, 0.64, 0.66, 0.52, 'kraft'),
        (-2.2, 0.42, 1.12, 0.5, 0.52, 0.4, 'sky'),
        (-1.3, -0.4, 0, 0.84, 0.82, 0.9, 'kraft'), (-1.3, 0.44, 0, 0.8, 0.8, 0.86, 'cream'),
        (-1.3, -0.38, 0.9, 0.76, 0.76, 0.7, 'kraft'), (-1.3, 0.44, 0.86, 0.74, 0.74, 0.7, 'kraft'),
    ):
        parcel(w, d, h, (x, y, Z0 + z), mat)
    # 驾驶室
    rbox(1.62, 1.74, 1.56, (1.86, 0, 1.5), 'blue', bevel=0.24, name='truck-cab')
    rbox(1.2, 1.6, 0.62, (1.5, 0, 2.42), 'blue_l', bevel=0.2, name='truck-fairing')
    rbox(0.08, 1.4, 0.66, (2.66, 0, 1.78), 'glass', bevel=0.04, name='truck-windshield')
    rbox(0.72, 0.06, 0.58, (2.0, -0.875, 1.8), 'glass', bevel=0.05, name='truck-window')
    rbox(0.3, 0.04, 0.07, (1.62, -0.88, 1.36), 'white', bevel=0.02, name='truck-handle')
    rbox(0.12, 0.1, 0.3, (2.5, -0.98, 1.74), 'navy', bevel=0.03, name='truck-mirror')
    rbox(0.2, 1.78, 0.24, (2.66, 0, 0.74), 'grey', bevel=0.07, name='truck-bumper')
    for x in (1.8, -1.2, -2.2):
        for y in (-0.72, 0.72):
            cyl(0.48, 0.34, (x, y, 0.48), 'tyre', rot=(90, 0, 0), bevel=0.09, name='truck-tyre')
            cyl(0.23, 0.37, (x, y, 0.48), 'grey', rot=(90, 0, 0), bevel=0.04, name='truck-hub')
    # 车尾的灯
    for y in (-0.78, 0.78):
        rbox(0.05, 0.2, 0.12, (X0 - 0.01, y, 0.74), 'red', bevel=0.03, name='truck-tail-light')


def cargo_pile():
    """车旁地上的一堆货：纸箱和循环箱。"""
    parcel(1.0, 0.9, 0.8, (0, 0, 0), 'kraft', rz=8)
    parcel(0.8, 0.76, 0.62, (0.05, 0, 0.8), 'cream', rz=-10)
    parcel(0.56, 0.54, 0.44, (0.02, 0.02, 1.42), 'kraft', rz=14)
    parcel(0.8, 0.74, 0.66, (1.0, -0.35, 0), 'sky', rz=-6)


def limb(p0, p1, r, mat, name='limb'):
    """两点之间的一段圆柱，两头是球，用来做胳膊和腿。"""
    a, b = Vector(p0), Vector(p1)
    d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=r, depth=d.length, location=(a + b) / 2)
    ob = bpy.context.active_object
    ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    _finish(ob, mat, name)
    ball(r, p0, mat, name=name + '-a')
    ball(r, p1, mat, name=name + '-b')


def courier():
    """快递员：续途蓝的工装和帽子，右手托着一个包裹，左手扶帽檐。正面朝 -Y，脚底在 z=0，身高约 2.07。"""
    for sx in (-1, 1):
        rbox(0.2, 0.37, 0.06, (sx * 0.14, -0.05, 0.03), 'white', bevel=0.025, seg=3, name='courier-sole')
        rbox(0.2, 0.36, 0.13, (sx * 0.14, -0.05, 0.115), 'tyre', bevel=0.055, name='courier-shoe')
        limb((sx * 0.14, 0, 0.17), (sx * 0.125, 0, 0.98), 0.105, 'navy', name='courier-leg')
    rbox(0.47, 0.27, 0.24, (0, 0, 1.0), 'navy', bevel=0.1, name='courier-hip')
    rbox(0.54, 0.31, 0.6, (0, 0, 1.33), 'blue', bevel=0.14, name='courier-torso')
    rbox(0.11, 0.02, 0.075, (0.14, -0.158, 1.47), 'white', bevel=0.012, seg=2, name='courier-badge')
    cyl(0.075, 0.12, (0, 0, 1.66), 'skin', bevel=0.01, name='courier-neck')
    ball(0.2, (0, 0, 1.83), 'skin', scale=(1, 0.96, 1.04), name='courier-head')
    ball(0.203, (0, 0.03, 1.86), 'tyre', scale=(1, 1, 0.82), name='courier-hair')
    for sx in (-1, 1):
        ball(0.04, (sx * 0.2, -0.01, 1.81), 'skin', name='courier-ear')
        ball(0.022, (sx * 0.075, -0.172, 1.82), 'tyre', name='courier-eye')
    # 帽子和帽檐
    ball(0.218, (0, 0.005, 1.93), 'blue', scale=(1, 1, 0.6), name='courier-cap')
    cyl(0.17, 0.03, (0, -0.16, 1.895), 'blue_d', rot=(-6, 0, 0), bevel=0.012, name='courier-visor')
    # 右臂（画面左边）托着包裹
    limb((-0.31, 0, 1.55), (-0.4, -0.06, 1.2), 0.08, 'blue', name='courier-arm-r')
    limb((-0.4, -0.06, 1.2), (-0.16, -0.42, 1.16), 0.075, 'blue', name='courier-forearm-r')
    ball(0.075, (-0.1, -0.49, 1.19), 'skin', name='courier-hand-r')
    parcel(0.42, 0.32, 0.34, (-0.08, -0.33, 1.24), 'kraft', rz=6)
    # 左臂抬起扶帽檐
    limb((0.31, 0, 1.55), (0.6, -0.04, 1.68), 0.08, 'blue', name='courier-arm-l')
    limb((0.6, -0.04, 1.68), (0.29, -0.19, 1.91), 0.075, 'blue', name='courier-forearm-l')
    ball(0.075, (0.24, -0.215, 1.945), 'skin', name='courier-hand-l')


def avatar():
    """「我的」页头像里的人：和快递员同一个画风的半身像（续途蓝上衣、深色短发），正面朝 -Y。只到胸口，放进圆形头像框里用。"""
    rbox(1.3, 0.56, 1.4, (0, 0, 0.0), 'blue', bevel=0.26, name='avatar-torso')  # 往下留长一些，圆框裁掉的是衣服不是底边
    rbox(0.5, 0.3, 0.12, (0, -0.1, 0.68), 'white', bevel=0.05, name='avatar-collar')
    cyl(0.16, 0.24, (0, -0.02, 0.8), 'skin', bevel=0.02, name='avatar-neck')
    ball(0.42, (0, -0.02, 1.24), 'skin', scale=(1, 0.95, 1.06), name='avatar-head')
    # 头发：后脑勺一整片，前额一绺斜刘海
    ball(0.44, (0, 0.06, 1.33), 'tyre', scale=(1.02, 1, 0.9), name='avatar-hair')
    ball(0.3, (-0.1, -0.2, 1.6), 'tyre', scale=(1.25, 0.72, 0.44), name='avatar-fringe')
    for sx in (-1, 1):
        ball(0.085, (sx * 0.42, 0, 1.2), 'skin', name='avatar-ear')
        ball(0.046, (sx * 0.155, -0.385, 1.23), 'tyre', name='avatar-eye')
        ball(0.07, (sx * 0.25, -0.345, 1.1), 'blush', scale=(1, 0.4, 0.7), name='avatar-cheek')
    # 微笑：一小段弯弧
    for i in range(25):
        t = (i - 12) / 12
        ball(0.016, (t * 0.085, -0.405 + abs(t) * 0.012, 1.075 + t * t * 0.03), 'tyre', name='avatar-smile')


def confetti():
    """卡车周围飘着的小点和小弯钩，呼应参考图里的彩带。"""
    for x, z, r, mat in ((-3.9, 2.9, 0.12, 'blue'), (-2.9, 3.7, 0.08, 'amber'), (0.2, 3.9, 0.11, 'blue_l'), (3.5, 3.2, 0.09, 'blue'), (-4.2, 1.4, 0.1, 'blue_l'), (3.9, 2.0, 0.07, 'amber')):
        ball(r, (x, 0.2, z), mat, name='dot')
    for x, z, mat in ((-3.5, 3.5, 'blue_l'), (2.3, 3.8, 'blue'), (4.0, 2.7, 'blue_l')):
        for i, sgn in enumerate((1, -1)):
            t = torus(0.16, 0.045, (x + i * 0.32, 0.2, z), mat, rot=(90, 0, 0), name='squiggle')
            # 只留半圈：上半圈和下半圈交替，拼成一个 S 形
            bm = bmesh.new()
            bm.from_mesh(t.data)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y * sgn < -0.001], context='VERTS')
            bm.to_mesh(t.data)
            bm.free()


def locker():
    """智能回收柜。"""
    rbox(1.95, 0.8, 2.2, (0, 0, 1.18), 'shell', bevel=0.08, name='locker-body')
    rbox(2.0, 0.86, 0.36, (0, 0, 2.42), 'blue', bevel=0.1, name='locker-top')
    rbox(0.8, 0.03, 0.12, (0, -0.44, 2.42), 'white', bevel=0.04, name='locker-sign')
    rbox(1.9, 0.76, 0.1, (0, 0, 0.05), 'navy', bevel=0.03, name='locker-foot')
    cols = [-0.62, 0, 0.62]
    rows = [0.42, 1.04, 1.66]
    tint = {(0, 2): 'blue_l', (2, 2): 'sky', (0, 1): 'sky', (2, 1): 'blue_l', (0, 0): 'blue_l', (1, 0): 'sky', (2, 0): 'blue', (1, 2): 'sky'}
    for ci, x in enumerate(cols):
        for ri, z in enumerate(rows):
            if (ci, ri) == (1, 1):
                rbox(0.54, 0.04, 0.54, (x, -0.41, z), 'glass', bevel=0.05, name='locker-screen')
                qr(x, -0.435, z, 0.3, mat='sky', depth=0.015)
                continue
            rbox(0.54, 0.04, 0.54, (x, -0.41, z), tint[(ci, ri)], bevel=0.05, name='locker-door')
            cyl(0.035, 0.05, (x + 0.19, -0.44, z), 'white', rot=(90, 0, 0), bevel=0.01, verts=24, name='locker-knob')


def store():
    """商家门店。"""
    rbox(2.3, 1.4, 1.5, (0, 0, 0.75), 'shell', bevel=0.08, name='store-body')
    rbox(2.46, 1.56, 0.16, (0, 0, 1.58), 'blue_l', bevel=0.05, name='store-roof')
    for i in range(5):
        rbox(0.46, 0.62, 0.1, (-0.92 + i * 0.46, -0.93, 1.3), 'blue' if i % 2 == 0 else 'white', bevel=0.04, rot=(-24, 0, 0), name='store-awning')
    rbox(1.3, 0.14, 0.46, (0, -0.5, 1.92), 'blue', bevel=0.1, name='store-sign')
    rbox(0.7, 0.03, 0.1, (0, -0.58, 1.92), 'white', bevel=0.04, name='store-sign-text')
    rbox(0.52, 0.05, 0.9, (0.62, -0.71, 0.47), 'navy', bevel=0.04, name='store-door')
    cyl(0.035, 0.06, (0.44, -0.745, 0.48), 'amber', rot=(90, 0, 0), bevel=0.01, verts=24, name='store-knob')
    rbox(0.96, 0.05, 0.62, (-0.5, -0.71, 0.66), 'blue_l', bevel=0.04, name='store-window')
    rbox(1.04, 0.1, 0.07, (-0.5, -0.74, 0.32), 'grey', bevel=0.02, name='store-sill')


def parcel(w, d, h, loc, mat='kraft', rz=0):
    """一个小包裹：纸箱加一道封箱带。"""
    x, y, z = loc
    rbox(w, d, h, (x, y, z + h / 2), mat, bevel=0.02, seg=2, rot=(0, 0, rz), name='parcel')
    rbox(w * 0.2, d * 1.02, h * 1.02, (x, y, z + h / 2), 'white', bevel=0.008, seg=1, rot=(0, 0, rz), name='parcel-tape')


def station():
    """快递驿站：敞开的门面、货架上码着包裹、半卷的卷帘门、门口的取件台。"""
    rbox(2.4, 1.5, 1.72, (0, 0, 0.86), 'shell', bevel=0.08, name='station-body')
    rbox(2.54, 1.64, 0.14, (0, 0, 1.79), 'blue', bevel=0.05, name='station-roof')
    # 门头招牌：包裹图形 + 字
    rbox(2.2, 0.12, 0.4, (0, -0.72, 1.46), 'blue', bevel=0.07, name='station-sign')
    rbox(0.24, 0.03, 0.2, (-0.74, -0.79, 1.46), 'white', bevel=0.03, name='station-sign-box')
    rbox(0.06, 0.034, 0.2, (-0.74, -0.792, 1.46), 'blue_l', bevel=0.008, seg=1, name='station-sign-tape')
    rbox(0.9, 0.03, 0.1, (0.1, -0.79, 1.46), 'white', bevel=0.04, name='station-sign-text')
    # 敞开的门洞和里面的货架
    rbox(2.0, 0.06, 1.12, (0, -0.735, 0.62), 'glass', bevel=0.03, name='station-open')
    for z in (0.36, 0.76):
        rbox(1.86, 0.2, 0.045, (0, -0.8, z), 'white', bevel=0.015, seg=2, name='station-shelf')
    row = [(-0.72, 0.3, 0.24, 'kraft'), (-0.36, 0.26, 0.3, 'blue_l'), (0.02, 0.34, 0.22, 'kraft'), (0.42, 0.24, 0.28, 'white'), (0.74, 0.28, 0.24, 'kraft')]
    for i, z in enumerate((0.383, 0.783)):
        for x, w, h, mat in (row if i == 0 else row[::-1]):
            parcel(w, 0.16, h, (x if i == 0 else -x, -0.81, z), mat)
    # 半卷的卷帘门
    for i in range(3):
        rbox(2.0, 0.07, 0.055, (0, -0.76, 1.2 - i * 0.062), 'grey', bevel=0.02, seg=2, name='station-shutter')
    # 门口：取件台和一摞包裹
    rbox(0.62, 0.4, 0.46, (0.78, -1.22, 0.23), 'blue', bevel=0.05, name='station-desk')
    rbox(0.68, 0.46, 0.05, (0.78, -1.22, 0.485), 'white', bevel=0.02, name='station-desk-top')
    parcel(0.46, 0.4, 0.34, (-0.82, -1.2, 0), 'kraft', rz=12)
    parcel(0.32, 0.3, 0.24, (-0.8, -1.2, 0.34), 'kraft', rz=-8)


def recycle():
    """社区回收站：斜顶小亭、投递口、循环标志。"""
    rbox(1.9, 1.1, 1.5, (0, 0, 0.8), 'shell', bevel=0.08, name='recycle-body')
    rbox(1.84, 1.04, 0.1, (0, 0, 0.05), 'navy', bevel=0.03, name='recycle-foot')
    prism([(-0.72, 1.5), (0.72, 1.5), (0.6, 1.92), (-0.72, 1.62)], 'x', -1.04, 1.04, 'green', bevel=0.035, name='recycle-roof')
    # 投递口
    rbox(1.3, 0.05, 0.34, (0, -0.56, 1.2), 'glass', bevel=0.06, name='recycle-slot')
    rbox(1.3, 0.05, 0.14, (0, -0.6, 1.33), 'green_d', bevel=0.04, rot=(-18, 0, 0), name='recycle-slot-flap')
    # 循环标志：一个开口的环加两个箭头
    cyl(0.4, 0.05, (0, -0.565, 0.56), 'green', rot=(90, 0, 0), bevel=0.015, name='recycle-badge')
    torus(0.21, 0.045, (0, -0.6, 0.56), 'white', rot=(90, 0, 0), name='recycle-ring')
    rbox(0.2, 0.08, 0.14, (0.21, -0.6, 0.6), 'green', bevel=0.01, seg=1, name='recycle-gap')
    rbox(0.2, 0.08, 0.14, (-0.21, -0.6, 0.52), 'green', bevel=0.01, seg=1, name='recycle-gap')
    cone(0.11, 0.16, (0.21, -0.605, 0.5), 'white', rot=(180, 0, 0), name='recycle-arrow')
    cone(0.11, 0.16, (-0.21, -0.605, 0.62), 'white', name='recycle-arrow')


def post():
    """邮政网点：人字顶小屋、信封标志、门口的邮筒。"""
    rbox(2.1, 1.4, 1.3, (0, 0, 0.65), 'shell', bevel=0.07, name='post-body')
    prism([(-1.2, 1.26), (1.2, 1.26), (0, 2.06)], 'y', -0.8, 0.8, 'blue', bevel=0.05, name='post-roof')
    prism([(-0.92, 1.33), (0.92, 1.33), (0, 1.94)], 'y', -0.83, -0.79, 'shell', bevel=0.012, name='post-gable')
    # 山墙上的信封
    rbox(0.6, 0.04, 0.38, (0, -0.84, 1.55), 'white', bevel=0.04, name='post-envelope')
    rbox(0.66, 0.03, 0.44, (0, -0.83, 1.55), 'blue', bevel=0.05, name='post-envelope-edge')
    for sx in (-1, 1):
        rbox(0.36, 0.05, 0.04, (sx * 0.145, -0.86, 1.63), 'blue', bevel=0.012, seg=1, rot=(0, -sx * 34, 0), name='post-envelope-flap')
    # 门和窗
    rbox(0.5, 0.05, 0.86, (0.5, -0.71, 0.45), 'navy', bevel=0.04, name='post-door')
    cyl(0.035, 0.06, (0.33, -0.745, 0.46), 'amber', rot=(90, 0, 0), bevel=0.01, verts=24, name='post-knob')
    rbox(0.74, 0.05, 0.5, (-0.46, -0.71, 0.68), 'blue_l', bevel=0.04, name='post-window')
    rbox(0.82, 0.1, 0.06, (-0.46, -0.74, 0.4), 'grey', bevel=0.02, name='post-sill')
    # 邮筒
    cyl(0.22, 0.74, (-1.0, -1.16, 0.43), 'green', bevel=0.04, name='post-pillar')
    cyl(0.26, 0.1, (-1.0, -1.16, 0.05), 'green_d', bevel=0.03, name='post-pillar-foot')
    ball(0.25, (-1.0, -1.16, 0.8), 'green_d', scale=(1, 1, 0.5), name='post-pillar-cap')
    rbox(0.24, 0.05, 0.05, (-1.0, -1.37, 0.6), 'navy', bevel=0.015, seg=2, name='post-pillar-slot')


def phone():
    """手机，屏幕上是扫码界面。"""
    rbox(1.0, 0.13, 1.95, (0, 0, 0.975), 'navy', bevel=0.12, name='phone-body')
    rbox(0.88, 0.02, 1.8, (0, -0.066, 0.975), 'white', bevel=0.08, name='phone-screen')
    rbox(0.6, 0.02, 0.6, (0, -0.074, 1.15), 'sky', bevel=0.06, name='phone-qr-bg')
    qr(0, -0.086, 1.15, 0.44, depth=0.012)
    rbox(0.6, 0.025, 0.17, (0, -0.078, 0.42), 'blue', bevel=0.07, name='phone-btn')
    rbox(0.3, 0.02, 0.05, (0, -0.074, 1.68), 'grey', bevel=0.02, name='phone-line')


def coins(n=3):
    """积分：金币堆。"""
    offs = [(0, 0), (0.07, -0.04), (-0.05, 0.03), (0.03, 0.05)]
    for i in range(n):
        x, y = offs[i % 4]
        cyl(0.62, 0.17, (x, y, 0.085 + i * 0.185), 'amber', bevel=0.05, name='coin')
        cyl(0.45, 0.02, (x, y, 0.18 + i * 0.185), 'amber_d', bevel=0.008, name='coin-in')


def pin():
    """网点定位针。"""
    cyl(0.5, 0.05, (0, 0, 0.025), 'blue_l', bevel=0.02, name='pin-ring')
    cyl(0.3, 0.06, (0, 0, 0.035), 'sky', bevel=0.02, name='pin-ring-in')
    cone(0.5, 1.15, (0, 0, 0.7), 'blue', rot=(180, 0, 0), name='pin-tip')
    ball(0.62, (0, 0, 1.5), 'blue', name='pin-head')
    ball(0.26, (0, -0.46, 1.56), 'white', scale=(1, 0.55, 1), name='pin-dot')


def tree():
    """环保成长：一棵树。"""
    cyl(0.62, 0.12, (0, 0, 0.06), 'green', bevel=0.05, name='tree-ground')
    cyl(0.12, 1.1, (0, 0, 0.6), 'wood', bevel=0.03, name='tree-trunk')
    ball(0.62, (0, 0, 1.55), 'green', name='tree-a')
    ball(0.46, (-0.5, -0.1, 1.28), 'green_d', name='tree-b')
    ball(0.44, (0.5, 0.05, 1.3), 'green_d', name='tree-c')
    ball(0.4, (0.12, -0.3, 1.95), 'green', name='tree-d')


def gift():
    """兑换礼品。"""
    rbox(1.3, 1.3, 0.95, (0, 0, 0.475), 'shell', bevel=0.08, name='gift-body')
    rbox(1.42, 1.42, 0.3, (0, 0, 1.06), 'sky', bevel=0.08, name='gift-lid')
    rbox(0.26, 1.44, 1.24, (0, 0, 0.61), 'blue', bevel=0.04, name='gift-ribbon-a')
    rbox(1.44, 0.26, 1.24, (0, 0, 0.61), 'blue', bevel=0.04, name='gift-ribbon-b')
    ball(0.3, (-0.3, 0, 1.34), 'blue', scale=(1.15, 0.7, 0.62), name='gift-bow-a')
    ball(0.3, (0.3, 0, 1.34), 'blue', scale=(1.15, 0.7, 0.62), name='gift-bow-b')
    ball(0.15, (0, 0, 1.36), 'blue_d', name='gift-knot')


def scan():
    """扫码：二维码牌加四角取景框。"""
    rbox(1.5, 0.16, 1.5, (0, 0, 0.9), 'shell', bevel=0.14, name='scan-tile')
    qr(0, -0.09, 0.9, 1.0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            rbox(0.42, 0.1, 0.1, (sx * 0.74, -0.02, 0.9 + sz * 0.9), 'blue', bevel=0.045, name='scan-corner-h')
            rbox(0.1, 0.1, 0.42, (sx * 0.9, -0.02, 0.9 + sz * 0.74), 'blue', bevel=0.045, name='scan-corner-v')


def clipboard():
    """订单：夹板与清单。"""
    rbox(1.4, 0.1, 1.8, (0, 0, 0.9), 'blue', bevel=0.1, name='clip-board')
    rbox(1.18, 0.03, 1.5, (0, -0.06, 0.86), 'white', bevel=0.05, name='clip-paper')
    rbox(0.6, 0.12, 0.22, (0, -0.04, 1.72), 'navy', bevel=0.07, name='clip-clip')
    for i in range(4):
        z = 1.34 - i * 0.3
        rbox(0.16, 0.03, 0.16, (-0.38, -0.08, z), 'blue' if i < 2 else 'grey', bevel=0.04, name='clip-check')
        rbox(0.56 - (i % 2) * 0.14, 0.03, 0.07, (0.12 - (i % 2) * 0.07, -0.08, z), 'grey', bevel=0.03, name='clip-line')


def chart():
    """数据：柱状图。"""
    rbox(2.0, 1.0, 0.14, (0, 0, 0.07), 'shell', bevel=0.06, name='chart-base')
    for i, (h, m) in enumerate([(0.55, 'blue_l'), (0.95, 'blue'), (1.45, 'navy')]):
        rbox(0.46, 0.5, h, (-0.6 + i * 0.6, 0, 0.14 + h / 2), m, bevel=0.07, name='chart-bar')


def wallet():
    """押金与免押：卡包、卡片和金币。"""
    rbox(1.6, 0.34, 1.05, (0, 0, 0.525), 'navy', bevel=0.14, name='wallet-body')
    rbox(1.3, 0.05, 0.6, (0.02, -0.06, 1.12), 'white', bevel=0.06, rot=(0, 0, 0), name='wallet-card')
    rbox(1.3, 0.055, 0.14, (0.02, -0.065, 1.2), 'blue', bevel=0.02, name='wallet-card-stripe')
    rbox(1.6, 0.1, 0.62, (0, -0.19, 0.38), 'blue', bevel=0.1, name='wallet-flap')
    cyl(0.1, 0.06, (0.52, -0.25, 0.42), 'amber', rot=(90, 0, 0), bevel=0.02, name='wallet-snap')


def sparkle():
    """清洁：泡泡。"""
    ball(0.5, (0, 0, 0.6), 'sky', name='bubble-a')
    ball(0.32, (0.6, -0.1, 0.36), 'blue_l', name='bubble-b')
    ball(0.22, (-0.52, -0.2, 0.26), 'white', name='bubble-c')
    ball(0.16, (0.34, -0.3, 1.1), 'white', name='bubble-d')


def shadow_mat():
    """脚下的接触阴影：中心最深、向外渐隐到全透明，不依赖灯光，所以不会被画面边缘截断。"""
    if 'shadow' in bpy.data.materials:
        return bpy.data.materials['shadow']
    m = bpy.data.materials.new('shadow')
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    clear = nt.nodes.new('ShaderNodeBsdfTransparent')
    dark = nt.nodes.new('ShaderNodeEmission')
    dark.inputs['Color'].default_value = lin('#0B1E38')
    dark.inputs['Strength'].default_value = 0.0
    coord = nt.nodes.new('ShaderNodeTexCoord')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Location'].default_value = (-1, -1, 0)
    mapping.inputs['Scale'].default_value = (2, 2, 1)
    grad = nt.nodes.new('ShaderNodeTexGradient')
    grad.gradient_type = 'SPHERICAL'
    power = nt.nodes.new('ShaderNodeMath')
    power.operation = 'POWER'
    power.inputs[1].default_value = 1.5
    gain = nt.nodes.new('ShaderNodeMath')
    gain.operation = 'MULTIPLY'
    gain.inputs[1].default_value = 0.42
    nt.links.new(coord.outputs['Generated'], mapping.inputs['Vector'])
    nt.links.new(mapping.outputs['Vector'], grad.inputs['Vector'])
    nt.links.new(grad.outputs['Fac'], power.inputs[0])
    nt.links.new(power.outputs[0], gain.inputs[0])
    nt.links.new(gain.outputs[0], mix.inputs['Fac'])
    nt.links.new(clear.outputs[0], mix.inputs[1])
    nt.links.new(dark.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    return m


def contact_shadow(group):
    bpy.context.view_layer.update()
    pts = [ob.matrix_world @ Vector(c) for ob in group.e.children if ob.type == 'MESH' for c in ob.bound_box]
    if not pts or min(p.z for p in pts) > 0.08:  # 叠在别的物件上面的不画地面阴影
        return
    x0, x1 = min(p.x for p in pts), max(p.x for p in pts)
    y0, y1 = min(p.y for p in pts), max(p.y for p in pts)
    bpy.ops.mesh.primitive_plane_add(size=1, location=((x0 + x1) / 2 + 0.1, (y0 + y1) / 2 + 0.04, 0.004))
    ob = bpy.context.active_object
    ob.name = 'shadow'
    ob.scale = ((x1 - x0) * 1.5 + 0.3, (y1 - y0) * 1.6 + 0.3, 1)
    ob.data.materials.append(shadow_mat())
    ob.visible_shadow = False
    ob.visible_diffuse = False
    ob.visible_glossy = False


def torus(R, r, loc, mat, rot=(0, 0, 0), name='torus'):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=48, minor_segments=16, location=loc, rotation=[math.radians(a) for a in rot])
    return _finish(bpy.context.active_object, mat, name)


def ticket():
    """优惠券。"""
    rbox(1.2, 0.14, 1.0, (-0.28, 0, 0.6), 'blue', bevel=0.1, name='ticket-main')
    rbox(0.56, 0.14, 1.0, (0.62, 0, 0.6), 'blue_l', bevel=0.1, name='ticket-stub')
    for i in range(4):
        rbox(0.05, 0.16, 0.1, (0.325, 0, 0.27 + i * 0.22), 'white', bevel=0.02, seg=2, name='ticket-perf')
    rbox(0.6, 0.03, 0.12, (-0.3, -0.08, 0.76), 'white', bevel=0.04, name='ticket-line-a')
    rbox(0.4, 0.03, 0.1, (-0.4, -0.08, 0.5), 'sky', bevel=0.04, name='ticket-line-b')


def bell():
    """消息通知。"""
    cone(0.74, 0.9, (0, 0, 0.75), 'amber', r2=0.36, name='bell-body')
    ball(0.36, (0, 0, 1.2), 'amber', name='bell-top')
    cyl(0.84, 0.13, (0, 0, 0.3), 'amber', bevel=0.05, name='bell-rim')
    ball(0.17, (0, 0, 0.17), 'amber_d', name='bell-clapper')
    ball(0.1, (0, 0, 1.6), 'amber_d', name='bell-knob')


def trophy():
    """环保成就：奖杯。"""
    rbox(0.9, 0.9, 0.22, (0, 0, 0.11), 'navy', bevel=0.06, name='trophy-base')
    cyl(0.12, 0.5, (0, 0, 0.45), 'amber_d', bevel=0.03, name='trophy-stem')
    cone(0.26, 0.85, (0, 0, 1.1), 'amber', r2=0.62, name='trophy-cup')
    cyl(0.64, 0.08, (0, 0, 1.54), 'amber', bevel=0.03, name='trophy-lip')
    for sx in (-1, 1):
        torus(0.26, 0.065, (sx * 0.6, 0, 1.2), 'amber', rot=(90, 0, 0), name='trophy-handle')


def megaphone():
    """社区活动：喇叭。"""
    cone(0.22, 1.3, (0, 0, 0.9), 'blue', rot=(0, 90, 0), r2=0.66, name='mega-horn')
    cyl(0.7, 0.1, (0.66, 0, 0.9), 'white', rot=(0, 90, 0), bevel=0.04, name='mega-rim')
    cyl(0.26, 0.34, (-0.78, 0, 0.9), 'navy', rot=(0, 90, 0), bevel=0.06, name='mega-back')
    rbox(0.2, 0.2, 0.62, (-0.35, 0, 0.4), 'navy', bevel=0.08, name='mega-handle')


def shield():
    """平台免押：带对勾的保障徽章。"""
    rbox(1.35, 0.34, 1.5, (0, 0, 0.85), 'blue', bevel=0.3, seg=4, soft=2, name='shield-body')
    rbox(0.16, 0.08, 0.46, (-0.2, -0.2, 0.74), 'white', bevel=0.04, rot=(0, -42, 0), name='shield-check-a')
    rbox(0.16, 0.08, 0.82, (0.16, -0.2, 0.9), 'white', bevel=0.04, rot=(0, 38, 0), name='shield-check-b')


def padlock(body='amber'):
    """押金冻结：一把小锁。"""
    torus(0.27, 0.075, (0, 0, 0.76), 'steel', rot=(90, 0, 0), name='lock-shackle')
    rbox(0.9, 0.42, 0.72, (0, 0, 0.36), body, bevel=0.14, name='lock-body')
    cyl(0.085, 0.06, (0, -0.2, 0.43), 'navy', rot=(90, 0, 0), bevel=0.02, name='lock-hole')
    rbox(0.07, 0.06, 0.2, (0, -0.2, 0.31), 'navy', bevel=0.025, seg=2, name='lock-slot')


def gear():
    """设置：齿轮。"""
    cyl(0.6, 0.3, (0, 0, 0.85), 'blue_l', rot=(90, 0, 0), bevel=0.06, name='gear-body')
    for i in range(8):
        a = math.radians(i * 45)
        rbox(0.3, 0.28, 0.26, (math.cos(a) * 0.68, 0, 0.85 + math.sin(a) * 0.68), 'blue_l', bevel=0.06, rot=(0, -i * 45 + 90, 0), name='gear-tooth')
    cyl(0.24, 0.34, (0, 0, 0.85), 'navy', rot=(90, 0, 0), bevel=0.04, name='gear-hole')


def heart():
    """收藏。"""
    rbox(0.74, 0.42, 0.74, (0, 0, 0.72), 'red', bevel=0.12, rot=(0, 45, 0), soft=2, name='heart-tip')
    ball(0.37, (-0.27, 0, 1.0), 'red', scale=(1, 0.62, 1), name='heart-a')
    ball(0.37, (0.27, 0, 1.0), 'red', scale=(1, 0.62, 1), name='heart-b')


# 单个物件脚下用假的接触阴影；街道场景有真实地面，改用灯光投影
FAKE_SHADOWS = True


def put(fn, name, loc=(0, 0, 0), rz=0, s=1, rx=0, ry=0, **kw):
    g = Group(name)
    fn(**kw)
    g.place(loc, rz, s, rx, ry)
    if FAKE_SHADOWS:
        contact_shadow(g)
    return g


def put_bag(name='bag', loc=(0, 0, 0), rz=0, s=1):
    """放一只循环袋。全套素材只有一款袋子：用户的包装设计 pack_bag_v4（深蓝翻盖袋）。
    早先那只蓝色方盒子一样的通用袋子和 v1、v2 两版都已删掉，用户说它们奇怪。
    0.85 是为了让它在合成场景里和原来的通用袋子差不多大，各场景的摆位不用重调。"""
    return put(pack_bag_v4, name, loc=loc, rz=rz, s=s * 0.85)


# ---------- 场景 ----------
def s_bag():
    put(pack_bag_v4, 'bag', rz=-4)


def s_bag_white():
    put(pack_bag_v4, 'bag', rz=-4)


def s_van():
    put(van, 'van', rz=-12)


def s_locker():
    put(locker, 'locker', rz=-10)


def s_store():
    put(store, 'store', rz=-8)


def s_station():
    put(station, 'station', rz=-10)


def s_recycle():
    put(recycle, 'recycle', loc=(0.25, 0, 0), rz=-10)
    put(tree, 'tree', loc=(-1.25, 0.25, 0), s=0.62)


def s_post():
    put(post, 'post', rz=-10)


# 首页「归还进度」专用：按用户的包装实物，正面平视的角度
def s_pack_bag():
    put(pack_bag_v4, 'pack-bag', rz=-4)


def s_truck():
    """快递公司端任务页主视觉：一辆蓝色大货车。"""
    put(truck, 'truck', rz=-16)
    g = Group('confetti')
    confetti()
    g.place((0, 0.6, 0))


def s_truck_side():
    """快递公司端任务页主视觉：从侧面看的蓝色厢式大货车，车头朝右。"""
    put(truck_v2, 'truck')


def s_truck_open():
    """快递公司端任务页主视觉：从车尾看一辆开门装货的大货车，左边站着拿包裹的快递员，地上放着货物和循环袋。"""
    put(truck_open, 'truck', rz=95)
    put(courier, 'courier', loc=(-3.2, -4.45, 0), rz=22, s=1.16)
    put(cargo_pile, 'pile', loc=(-1.85, -4.1, 0), rz=10)
    put(pack_bag, 'bag-a', loc=(-1.15, -5.5, 0), rz=24, s=0.62)
    put(pack_bag, 'bag-b', loc=(-0.4, -5.8, 0), rz=10, s=0.52)


def s_courier():
    put(courier, 'courier', rz=22)


def s_pack_track():
    """包装追踪页的大图：更接近实物比例的循环袋。"""
    put(pack_bag_v4, 'pack-track', rz=-4)


def s_phone():
    put(phone, 'phone', rz=-18, rx=-10)


def s_coins():
    put(coins, 'coins', n=3)
    put(coins, 'coin1', loc=(0.95, -0.5, 0), n=1)


def s_pin():
    put(pin, 'pin')


def s_tree():
    put(tree, 'tree')


def s_gift():
    put(gift, 'gift', rz=-14)


def s_scan():
    put(scan, 'scan', rz=-16, rx=-12)


def s_clipboard():
    put(clipboard, 'clipboard', rz=-16, rx=-14)


def s_chart():
    put(chart, 'chart', rz=-12)


def s_wallet():
    put(wallet, 'wallet', rz=-14)
    put(coins, 'coin', loc=(1.05, -0.7, 0), n=2, s=0.62)


def s_clean():
    put_bag('bag', rz=-10)
    put(sparkle, 'bubbles', loc=(-0.85, -0.7, 0), s=0.8)  # 泡泡放在左前方，不挡右下角的标签


def s_consumer():
    """消费者：手机和一只循环袋。"""
    put(phone, 'phone', loc=(-0.55, 0.1, 0), rz=-20, rx=-10)
    put_bag('bag', loc=(0.75, -0.5, 0), rz=12, s=0.72)


def s_bags():
    """三只循环袋：后面一只 L 号，前面两只 M 号。续途只有循环袋，没有循环箱。"""
    put_bag('bag-a', loc=(0.15, 0.5, 0), rz=-8, s=1.22)
    put_bag('bag-b', loc=(-1.4, -0.3, 0), rz=10, s=0.9)
    put_bag('bag-c', loc=(1.85, -0.75, 0), rz=-20, s=0.7)


def s_hero_home():
    """首页主视觉：配送车和循环袋。"""
    put(van, 'van', loc=(0.9, 0.5, 0), rz=-14)
    put_bag('bag-a', loc=(-2.0, -0.7, 0), rz=12, s=1.0)
    put_bag('bag-b', loc=(-0.5, -1.5, 0), rz=-22, s=0.8)
    put(pin, 'pin', loc=(-3.3, 0.6, 0), s=0.7)


def s_hero_merchant():
    """商家端主视觉：门店和待发的循环袋。"""
    put(store, 'store', loc=(0.5, 0.5, 0), rz=-8)
    put_bag('bag-l', loc=(-1.75, -0.85, 0), rz=14, s=0.86)
    put_bag('bag-a', loc=(-0.55, -1.25, 0), rz=-10, s=0.62)
    put_bag('bag-b', loc=(-2.75, -1.5, 0), rz=-18, s=0.56)


def s_hero_courier():
    """快递公司端主视觉：配送车和回收柜。"""
    put(locker, 'locker', loc=(-1.9, 0.7, 0), rz=-6, s=0.9)
    put(van, 'van', loc=(1.0, -0.2, 0), rz=-16)
    put_bag('bag', loc=(-1.0, -1.1, 0), rz=-20, s=0.58)


def s_return():
    """归还：循环袋放进回收柜旁。"""
    put(locker, 'locker', loc=(0.3, 0.3, 0), rz=-8)
    put_bag('bag', loc=(-1.25, -0.8, 0), rz=-18, s=0.74)
    put(pin, 'pin', loc=(1.75, -0.6, 0), s=0.6)


def s_reward():
    """奖励：礼品、金币和树。"""
    put(gift, 'gift', loc=(0, 0, 0), rz=-14)
    put(coins, 'coins', loc=(1.25, -0.75, 0), n=3, s=0.72)
    put(tree, 'tree', loc=(-1.3, 0.3, 0), s=0.95)


def s_ticket():
    put(ticket, 'ticket', rz=-16, rx=-12)


def s_bell():
    put(bell, 'bell')


def s_trophy():
    put(trophy, 'trophy', rz=-12)


def s_megaphone():
    put(megaphone, 'megaphone', rz=18, ry=-16)


def s_shield():
    put(shield, 'shield', rz=-16, rx=-8)


def s_avatar():
    put(avatar, 'avatar')


def s_deposit_bag():
    """领用页选尺码用的循环袋（押金与免押这几页共用的一只）。"""
    put(pack_bag_v4, 'bag', rz=-4)


def s_deposit_free():
    """免押金：循环袋，前面一枚带对勾的保障徽章。"""
    put(pack_bag_v4, 'bag', rz=-4)
    put(shield, 'shield', loc=(1.05, -0.95, 0.02), rz=-12, rx=-6, s=0.8)


def s_deposit_paid():
    """支付押金：循环袋、一摞金币和一把锁（押金冻结，归还后退回）。"""
    put(pack_bag_v4, 'bag', rz=-4)
    put(coins, 'coins', loc=(1.5, -0.75, 0), n=3, s=0.66)
    put(coins, 'coin1', loc=(0.7, -1.4, 0), n=1, s=0.66)
    put(padlock, 'lock', loc=(-0.9, -0.95, 0), rz=14, s=0.72)


def s_deposit_hero():
    """押金与免押页的主视觉：循环袋在中间，左边保障徽章，右边金币和锁。"""
    put(pack_bag_v4, 'bag', rz=-4, s=1.12)
    put(shield, 'shield', loc=(-1.4, -0.85, 0.02), rz=14, rx=-6, s=0.86)
    put(coins, 'coins', loc=(1.75, -0.6, 0), n=4, s=0.7)
    put(coins, 'coin1', loc=(0.9, -1.4, 0), n=1, s=0.7)
    put(padlock, 'lock', loc=(2.35, -1.2, 0), rz=-10, s=0.62)


def s_gear():
    put(gear, 'gear', rz=-18, rx=-10)


def s_heart():
    put(heart, 'heart', rz=-14, rx=-8)


# ---------- 街道场景（网点详情页顶部的大图） ----------
def slab(x0, x1, y0, y1, h, mat, z0=0.0, bevel=0.05, name='slab'):
    return rbox(x1 - x0, y1 - y0, h, ((x0 + x1) / 2, (y0 + y1) / 2, z0 + h / 2), mat, bevel=bevel, seg=3, name=name)


def office(w=4.6, d=4.6, h=6.4, floors=4, cols=3):
    """办公楼：两面开窗，屋顶有光伏板。正面朝 -Y。"""
    rbox(w, d, h, (0, 0, h / 2), 'shell', bevel=0.1, name='office-body')
    rbox(w + 0.2, d + 0.2, 0.3, (0, 0, h + 0.05), 'grey', bevel=0.08, name='office-parapet')
    fh = (h - 1.5) / floors
    for f in range(floors):
        z = 1.5 + fh * (f + 0.5)
        for c in range(cols):
            t = (c + 0.5) / cols - 0.5
            rbox(w / cols * 0.7, 0.06, fh * 0.62, (t * (w - 0.5), -d / 2 - 0.01, z), 'blue_l', bevel=0.04, name='office-win')
            rbox(0.06, d / cols * 0.7, fh * 0.62, (-w / 2 - 0.01, t * (d - 0.5), z), 'blue_l', bevel=0.04, name='office-win')
    rbox(w * 0.34, 0.08, 1.1, (0, -d / 2 - 0.02, 0.56), 'navy', bevel=0.05, name='office-door')
    rbox(w * 0.5, 0.5, 0.1, (0, -d / 2 - 0.2, 1.24), 'blue', bevel=0.04, name='office-canopy')
    for i in range(2):
        for j in range(3):
            rbox(1.0, 0.74, 0.06, (-1.15 + j * 1.15, -0.55 + i * 1.15, h + 0.5), 'solar', bevel=0.02, seg=2, rot=(-20, 0, 0), name='office-solar')
            rbox(0.06, 0.06, 0.4, (-1.15 + j * 1.15, -0.3 + i * 1.15, h + 0.36), 'grey', bevel=0.01, seg=1, name='office-solar-leg')


def house(roof='blue_l'):
    """人字顶小屋。正面朝 -Y。"""
    rbox(2.6, 2.2, 1.6, (0, 0, 0.8), 'shell', bevel=0.07, name='house-body')
    prism([(-1.5, 1.52), (1.5, 1.52), (0, 2.6)], 'y', -1.25, 1.25, roof, bevel=0.05, name='house-roof')
    rbox(0.55, 0.05, 0.95, (0.6, -1.11, 0.5), 'navy', bevel=0.04, name='house-door')
    rbox(0.8, 0.05, 0.6, (-0.55, -1.11, 0.9), 'blue_l', bevel=0.04, name='house-window')
    rbox(0.05, 0.8, 0.6, (-1.31, 0, 0.9), 'blue_l', bevel=0.04, name='house-window')
    rbox(0.4, 0.4, 0.7, (0.75, 0.5, 2.3), 'grey', bevel=0.04, name='house-chimney')


def hedge(length=2.0, axis='x'):
    sx, sy = (length, 0.55) if axis == 'x' else (0.55, length)
    rbox(sx, sy, 0.55, (0, 0, 0.3), 'green_d', bevel=0.18, seg=4, name='hedge')


def railing(x0, x1, y):
    """沿 X 方向的一段栏杆。"""
    n = max(2, round((x1 - x0) / 1.5) + 1)
    for i in range(n):
        x = x0 + (x1 - x0) * i / (n - 1)
        rbox(0.14, 0.14, 0.62, (x, y, 0.16 + 0.31), 'curb', bevel=0.04, seg=2, name='rail-post')
    for z in (0.52, 0.72):
        rbox(x1 - x0, 0.07, 0.07, ((x0 + x1) / 2, y, z), 'curb', bevel=0.025, seg=2, name='rail-bar')


def lamp():
    cyl(0.07, 2.6, (0, 0, 1.3), 'grey', bevel=0.02, verts=24, name='lamp-pole')
    rbox(0.16, 0.7, 0.1, (0, -0.28, 2.6), 'grey', bevel=0.04, name='lamp-arm')
    rbox(0.22, 0.34, 0.08, (0, -0.52, 2.54), 'sky', bevel=0.03, name='lamp-head')


def street_ground():
    S = 0.16  # 人行道比路面高出这么多
    slab(-60, 60, -60, 60, 0.4, 'asphalt', z0=-0.4, bevel=0.02, name='road')
    # 四个街区：主路沿 X（y 在 ±2.1 之间），横路沿 Y（x 在 -9.9 到 -5.7）
    for x0, x1 in ((-60, -9.9), (-5.7, 60)):
        slab(x0, x1, 2.1, 60, S, 'pave', name='block')
        slab(x0, x1, -4.4, -2.1, S, 'pave', name='block')  # 河边的人行道
        slab(x0, x1, -60, -7.6, S, 'pave', name='block')
        # 河道
        slab(x0, x1, -7.6, -4.4, 0.05, 'water', bevel=0.01, name='water')
        slab(x0, x1, -4.62, -4.4, S + 0.02, 'curb', bevel=0.03, name='bank')
        slab(x0, x1, -7.6, -7.38, S + 0.02, 'curb', bevel=0.03, name='bank')
    slab(-5.7, 60, 2.1, 2.34, S + 0.02, 'curb', bevel=0.03, name='curb')
    slab(-5.7, 60, -2.34, -2.1, S + 0.02, 'curb', bevel=0.03, name='curb')
    railing(-5.3, 26, -4.5)
    railing(-5.3, 26, -7.5)
    railing(-30, -10.3, -4.5)
    # 横路过河的桥面两侧
    for x in (-9.75, -5.85):
        rbox(0.2, 3.5, 0.5, (x, -6.0, 0.25), 'curb', bevel=0.06, name='bridge-wall')
    # 车道线
    x = -4.0
    while x < 40:
        rbox(1.0, 0.13, 0.02, (x, 0, 0.012), 'white', bevel=0.004, seg=1, name='lane')
        x += 2.3
    x = -12.0
    while x > -40:
        rbox(1.0, 0.13, 0.02, (x, 0, 0.012), 'white', bevel=0.004, seg=1, name='lane')
        x -= 2.3
    for y0, step in ((3.4, 2.3), (-3.4, -2.3)):
        y = y0
        while abs(y) < 40:
            rbox(0.13, 1.0, 0.02, (-7.8, y, 0.012), 'white', bevel=0.004, seg=1, name='lane')
            y += step
    # 斑马线：路口四边
    for cx in (-4.9, -10.7):
        for i in range(7):
            rbox(1.15, 0.3, 0.02, (cx, -1.74 + i * 0.58, 0.012), 'white', bevel=0.004, seg=1, name='zebra')
    for cy in (2.9, -2.9):
        for i in range(7):
            rbox(0.3, 1.15, 0.02, (-9.54 + i * 0.58, cy, 0.012), 'white', bevel=0.004, seg=1, name='zebra')


def street(hero, hs=2.3, track=None):
    """一条街：hero 是这个网点的建筑，放在路对面正中，头顶一枚定位针。
    track 不为空时是包装追踪页的场景：路线从路口左边的家一直画到网点，用户的循环袋立在它当前所在的位置
    （'home' 在家门口，'station' 在网点门口）。"""
    global FAKE_SHADOWS
    FAKE_SHADOWS = False
    S = 0.16
    street_ground()
    # 网点和它门前的路线
    hx = 2.6
    g = put(hero, 'hero', loc=(hx, 0, S), s=hs)
    bpy.context.view_layer.update()
    box = [ob.matrix_world @ Vector(c) for ob in g.e.children for c in ob.bound_box]
    hy = 3.2 - min(p.y for p in box)  # 建筑最靠前的部分离路缘留出一条人行道
    g.e.location.y = hy
    top = max(p.z for p in box)
    half = max(abs(p.x - hx) for p in box) + 0.7
    put(pin, 'pin', loc=(hx, hy, top + 0.4), s=1.3)
    slab(hx - half, hx + half, 2.34, hy + 2.4, 0.03, 'curb', z0=S, bevel=0.01, name='plot')
    if track:
        # 归还路线：从家门口下到主路，过路口，到网点门前
        bx = -11.7
        rbox(hx - bx + 0.3, 0.3, 0.03, ((hx + bx) / 2, 1.05, 0.016), 'route', bevel=0.01, seg=2, name='route')
        rbox(0.3, 1.2, 0.03, (bx, 1.05 + 0.45, 0.016), 'route', bevel=0.01, seg=2, name='route')
        rbox(0.3, 1.3, 0.03, (bx, 2.1 + 0.65, S + 0.02), 'route', bevel=0.01, seg=2, name='route')
        cyl(0.42, 0.04, (bx, 3.4, S + 0.02), 'route', bevel=0.01, name='route-start')
        cyl(0.2, 0.05, (bx, 3.4, S + 0.03), 'white', bevel=0.01, name='route-start-dot')
        if track == 'home':
            put(pack_bag_v4, 'bag', loc=(bx - 0.1, 4.3, S), rz=-24, s=1.5)
        else:
            put(pack_bag_v4, 'bag', loc=(hx - half - 1.1, 3.6, S + 0.1), rz=-24, s=1.5)
        put(van, 'van', loc=(-20.5, -1.05, 0), rz=180, s=1.25)
    else:
        rbox(34, 0.3, 0.03, (hx - 17 + 0.15, 1.05, 0.016), 'route', bevel=0.01, seg=2, name='route')
        # 配送车迎面开来
        put(van, 'van', loc=(-1.6, -1.05, 0), rz=180, s=1.25)
    rbox(0.3, 3.05, 0.03, (hx, 1.05 + 1.375, 0.016), 'route', bevel=0.01, seg=2, name='route')
    rbox(0.3, 1.2, 0.03, (hx, 3.0, S + 0.045), 'route', bevel=0.01, seg=2, name='route')
    # 网点两侧和后面
    slab(-5.2, hx - half - 0.4, 2.9, 9.5, 0.1, 'lawn', z0=S, bevel=0.05, name='lawn')
    put(tree, 'tree-a', loc=(-4.2, 4.4, S + 0.1), s=1.35)
    put(tree, 'tree-b', loc=(-3.6, 7.8, S + 0.1), s=1.15)
    put(hedge, 'hedge-a', loc=(-3.9, 3.25, S + 0.1), length=2.0)
    put(lamp, 'lamp-a', loc=(12.4, -2.75, S), rz=180, s=1.1)
    put(lamp, 'lamp-b', loc=(8.2, 2.75, S), s=1.1)
    put(office, 'office', loc=(11.6, 7.4, S))
    slab(14.6, 24, 2.9, 10, 0.1, 'lawn', z0=S, bevel=0.05, name='lawn')
    put(tree, 'tree-c', loc=(16.2, 4.6, S + 0.1), s=1.4)
    put(tree, 'tree-d', loc=(18.8, 7.4, S + 0.1), s=1.2)
    slab(-5.2, 9, 10.4, 19, 0.1, 'lawn', z0=S, bevel=0.05, name='lawn')
    put(house, 'house-a', loc=(2.2, 14.2, S + 0.1), s=1.3, roof='blue_l')
    put(house, 'house-b', loc=(-3.0, 14.8, S + 0.1), s=1.2, roof='amber')
    put(hedge, 'hedge-b', loc=(1.0, 10.9, S + 0.1), length=6.0)
    put(tree, 'tree-e', loc=(6.9, 12.2, S + 0.1), s=1.3)
    put(office, 'office-b', loc=(14.5, 16.5, S), h=5.2, floors=3)
    # 路口左边的街区
    slab(-22, -10.5, 2.9, 12, 0.1, 'lawn', z0=S, bevel=0.05, name='lawn')
    put(house, 'house-c', loc=(-14.2, 6.6, S), s=1.35, roof='blue')
    if not track:  # 追踪场景里这个街角留给循环袋
        put(tree, 'tree-f', loc=(-11.6, 4.0, S + 0.1), s=1.2)
    put(tree, 'tree-g', loc=(-17.4, 4.2, S + 0.1), s=1.3)
    put(tree, 'tree-h', loc=(-11.8, 10.4, S + 0.1), s=1.1)
    # 河边和对岸
    put(tree, 'tree-i', loc=(1.6, -3.3, S), s=1.0)
    put(tree, 'tree-j', loc=(8.8, -3.3, S), s=1.1)
    put(hedge, 'hedge-c', loc=(5.2, -3.3, S), length=3.0)
    slab(-5.2, 30, -16, -8.0, 0.1, 'lawn', z0=S, bevel=0.05, name='lawn')
    put(tree, 'tree-k', loc=(-2.4, -9.4, S + 0.1), s=1.3)
    put(tree, 'tree-l', loc=(4.4, -10.2, S + 0.1), s=1.2)
    put(house, 'house-d', loc=(10.4, -11.0, S + 0.1), s=1.3, roof='blue_l')
    slab(-30, -10.4, -16, -8.0, 0.1, 'lawn', z0=S, bevel=0.05, name='lawn')
    put(tree, 'tree-m', loc=(-12.4, -9.6, S + 0.1), s=1.3)
    # 太阳光：整条街亮度一致，并投下真实的影子
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 2.9
    sun.angle = math.radians(6)
    ob = bpy.data.objects.new('sun', sun)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = (-13, -6, 14)
    aim(ob, (0, 0, 0))
    for n in ('key', 'fill', 'rim'):
        bpy.data.objects[n].data.energy = 0
    bg = next((n for n in bpy.context.scene.world.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg:
        bg.inputs['Strength'].default_value = 0.42


def s_street_station():
    street(station)


def s_street_locker():
    street(locker, hs=2.2)


def s_street_recycle():
    street(recycle, hs=2.4)


def s_street_store():
    street(store)


def s_street_post():
    street(post)


TRACK_HEROES = {'station': (station, 2.3), 'locker': (locker, 2.2), 'recycle': (recycle, 2.4), 'store': (store, 2.3), 'post': (post, 2.3)}


def track_scene(kind, where):
    def build():
        hero, hs = TRACK_HEROES[kind]
        street(hero, hs=hs, track=where)
    return build


# ---------- 兑换商品（积分兑换页，每件商品一个模型） ----------
def percent(cx, y, cz, s=1.0, mat='white'):
    """贴在 y 平面上的百分号。"""
    for dx, dz in ((-0.17, 0.17), (0.17, -0.17)):
        torus(0.1 * s, 0.04 * s, (cx + dx * s, y, cz + dz * s), mat, rot=(90, 0, 0), name='pct-o')
    rbox(0.07 * s, 0.05, 0.62 * s, (cx, y, cz), mat, bevel=0.02, seg=2, rot=(0, 32, 0), name='pct-bar')


def coupon(main='blue', stub='blue_l', mark=True):
    """一张立着的优惠券。"""
    rbox(1.5, 0.14, 1.0, (-0.25, 0, 0.6), main, bevel=0.1, name='coupon-main')
    rbox(0.56, 0.14, 1.0, (0.8, 0, 0.6), stub, bevel=0.1, name='coupon-stub')
    for i in range(4):
        rbox(0.05, 0.16, 0.1, (0.505, 0, 0.27 + i * 0.22), 'white', bevel=0.02, seg=2, name='coupon-perf')
    if mark:
        percent(-0.3, -0.085, 0.6, 1.0)


def paper_cup(body='cream', sleeve='coffee', lid='white', s=1.0):
    """外带咖啡杯。"""
    cone(0.36, 1.2, (0, 0, 0.6), body, r2=0.5, name='cup-body')
    cone(0.415, 0.46, (0, 0, 0.62), sleeve, r2=0.465, name='cup-sleeve')
    cyl(0.54, 0.1, (0, 0, 1.24), lid, bevel=0.03, name='cup-lid')
    cyl(0.4, 0.1, (0, 0, 1.32), lid, bevel=0.04, name='cup-lid-top')
    rbox(0.16, 0.06, 0.03, (0, -0.24, 1.375), 'navy', bevel=0.012, seg=2, name='cup-sip')


def r_coupon_shop():
    """满减券（日用百货）：券和一只购物袋。"""
    put(coupon, 'coupon', loc=(-0.1, 0.3, 0), rz=-14, rx=-10)
    g = Group('bag')
    rbox(0.8, 0.44, 0.86, (0, 0, 0.43), 'shell', bevel=0.05, name='shop-bag')
    for x in (-0.18, 0.18):
        torus(0.13, 0.028, (x, -0.02, 0.9), 'blue', rot=(90, 0, 0), name='shop-handle')
    rbox(0.34, 0.03, 0.34, (0, -0.225, 0.42), 'blue', bevel=0.08, name='shop-mark')
    g.place((0.85, -0.6, 0), rz=10, s=0.9)
    contact_shadow(g)


def r_coupon_outdoor():
    """满减券（户外用品）：券和一顶帐篷。"""
    put(coupon, 'coupon', loc=(-0.15, 0.4, 0), rz=-14, rx=-10, main='green_d', stub='leaf')
    g = Group('tent')
    prism([(-0.75, 0), (0.75, 0), (0, 0.95)], 'y', -0.6, 0.6, 'orange', bevel=0.04, name='tent')
    prism([(-0.26, 0), (0.26, 0), (0, 0.62)], 'y', -0.63, -0.58, 'navy', bevel=0.01, name='tent-door')
    g.place((0.75, -0.65, 0), rz=-24, s=0.92)
    contact_shadow(g)


def r_laundry():
    """洗衣抵扣券：一台洗衣机。"""
    rbox(1.3, 1.1, 1.6, (0, 0, 0.8), 'shell', bevel=0.09, name='wash-body')
    rbox(1.3, 0.04, 0.3, (0, -0.56, 1.38), 'sky', bevel=0.04, name='wash-panel')
    cyl(0.08, 0.06, (0.42, -0.59, 1.38), 'blue', rot=(90, 0, 0), bevel=0.02, verts=24, name='wash-knob')
    rbox(0.4, 0.03, 0.1, (-0.3, -0.59, 1.38), 'white', bevel=0.03, name='wash-display')
    cyl(0.46, 0.08, (0, -0.57, 0.68), 'grey', rot=(90, 0, 0), bevel=0.03, name='wash-door')
    cyl(0.35, 0.1, (0, -0.59, 0.68), 'blue_l', rot=(90, 0, 0), bevel=0.03, name='wash-glass')
    ball(0.12, (-0.1, -0.64, 0.6), 'white', scale=(1, 0.4, 1), name='wash-bubble')
    ball(0.07, (0.12, -0.64, 0.78), 'white', scale=(1, 0.4, 1), name='wash-bubble')
    rbox(1.2, 1.0, 0.08, (0, 0, 0.04), 'navy', bevel=0.02, name='wash-foot')


def r_coffee():
    """美式咖啡兑换券：一杯外带咖啡。"""
    put(paper_cup, 'cup', s=1.25)
    g = Group('beans')
    for x, y, r in ((0.0, 0.0, 20), (0.26, 0.1, -40), (0.1, -0.2, 70)):
        b = ball(0.12, (x, y, 0.07), 'coffee', scale=(1.25, 0.8, 0.55), name='bean')
        b.rotation_euler = (0, 0, math.radians(r))
    g.place((0.85, -0.55, 0))
    contact_shadow(g)


def r_coffee_two():
    """第二杯半价：两杯。"""
    put(paper_cup, 'cup-a', loc=(-0.42, 0.2, 0), s=1.2)
    put(paper_cup, 'cup-b', loc=(0.52, -0.3, 0), s=0.96, body='sky', sleeve='blue', lid='white')


def r_pour_over():
    """手冲咖啡体验券：分享壶和滤杯。"""
    cone(0.5, 0.75, (0, 0, 0.375), 'glass', r2=0.3, name='server')
    cone(0.46, 0.34, (0, 0, 0.19), 'coffee', r2=0.37, name='server-coffee')
    cyl(0.31, 0.08, (0, 0, 0.78), 'white', bevel=0.02, name='server-rim')
    cone(0.16, 0.56, (0, 0, 1.1), 'cream', r2=0.56, name='dripper')
    cyl(0.6, 0.05, (0, 0, 1.39), 'white', bevel=0.02, name='dripper-rim')
    cyl(0.48, 0.03, (0, 0, 1.405), 'coffee', bevel=0.01, name='dripper-coffee')
    torus(0.2, 0.045, (0.62, 0, 1.12), 'cream', rot=(90, 0, 0), name='dripper-handle')
    put(paper_cup, 'cup', loc=(0.95, -0.55, 0), s=0.62)


def r_basket():
    """超市 9 折券：一只装满的购物篮。"""
    cone(0.62, 0.7, (0, 0, 0.35), 'blue', r2=0.82, name='basket')
    for z in (0.22, 0.42):
        torus(0.69 + (z - 0.22) * 0.28, 0.025, (0, 0, z), 'blue_l', name='basket-band')
    cyl(0.84, 0.07, (0, 0, 0.7), 'blue_d', bevel=0.03, name='basket-rim')
    torus(0.8, 0.045, (0, 0.05, 0.7), 'navy', rot=(90, 0, 0), name='basket-handle')
    rbox(0.46, 0.34, 0.86, (-0.32, 0.14, 1.02), 'sky', bevel=0.05, rot=(0, -8, 0), name='milk')
    rbox(0.46, 0.34, 0.16, (-0.38, 0.14, 1.48), 'blue', bevel=0.04, rot=(0, -8, 0), name='milk-top')
    ball(0.3, (0.3, -0.14, 0.98), 'orange', name='orange')
    ball(0.26, (-0.04, -0.4, 0.92), 'red', name='apple')
    cyl(0.15, 0.9, (0.42, 0.28, 1.1), 'leaf', rot=(0, 14, 0), bevel=0.05, name='bottle')
    cyl(0.08, 0.18, (0.545, 0.28, 1.6), 'white', rot=(0, 14, 0), bevel=0.02, name='bottle-cap')


def r_fresh():
    """生鲜 85 折券：一筐蔬果。"""
    rbox(1.6, 1.1, 0.5, (0, 0, 0.25), 'bamboo', bevel=0.06, name='crate')
    for z in (0.16, 0.36):
        rbox(1.64, 1.14, 0.05, (0, 0, z), 'wood', bevel=0.015, seg=2, name='crate-band')
    ball(0.3, (-0.45, -0.15, 0.62), 'red', name='apple')
    cyl(0.02, 0.14, (-0.45, -0.15, 0.95), 'wood', bevel=0.005, verts=12, name='apple-stem')
    ball(0.29, (0.1, 0.18, 0.62), 'orange', name='orange')
    ball(0.26, (-0.12, -0.3, 0.58), 'amber', scale=(1, 1, 0.9), name='lemon')
    cone(0.02, 0.8, (0.52, -0.2, 0.72), 'orange', rot=(0, 62, 14), r2=0.13, name='carrot')
    for i, (dx, dz) in enumerate(((0.0, 0.0), (0.12, 0.1), (-0.06, 0.14))):
        ball(0.2, (0.5 + dx, 0.28, 0.72 + dz), 'leaf' if i else 'green_d', scale=(1, 0.8, 1.15), name='greens')


def r_free_ship():
    """包邮券：一只包裹和一张券。"""
    put(coupon, 'coupon', loc=(-0.25, 0.5, 0.05), rz=-14, rx=-10, mark=False)
    g = Group('parcel')
    rbox(1.1, 0.9, 0.74, (0, 0, 0.37), 'kraft', bevel=0.04, name='ship-box')
    rbox(0.2, 0.92, 0.76, (0, 0, 0.37), 'white', bevel=0.02, seg=2, name='ship-tape')
    rbox(0.34, 0.03, 0.24, (0.32, -0.455, 0.3), 'white', bevel=0.03, name='ship-label')
    g.place((0.45, -0.5, 0), rz=-18)
    contact_shadow(g)


def r_trash_bags():
    """可降解垃圾袋 3 卷。"""
    for i, (x, y) in enumerate(((-0.5, 0.25), (0.5, 0.25), (0.0, -0.3))):
        g = Group('roll')
        cyl(0.4, 0.95, (0, 0, 0.475), 'leaf' if i != 2 else 'green', bevel=0.06, name='roll')
        cyl(0.13, 0.97, (0, 0, 0.475), 'cream', bevel=0.01, name='roll-core')
        cyl(0.412, 0.34, (0, 0, 0.5), 'white', bevel=0.01, name='roll-label')
        cyl(0.416, 0.08, (0, 0, 0.5), 'green_d', bevel=0.005, name='roll-label-line')
        g.place((x, y, 0), rz=-10)
        contact_shadow(g)


def r_dishcloths():
    """棉质洗碗布 2 条：叠好的一摞。"""
    for i, mat in enumerate(('sky', 'cream')):
        rbox(1.4, 1.2, 0.22, (0.04 * i, -0.03 * i, 0.12 + i * 0.24), mat, bevel=0.09, seg=4, name='cloth')
        for x in (-0.36, 0.0, 0.36):
            rbox(0.07, 1.21, 0.225, (x + 0.04 * i, -0.03 * i, 0.12 + i * 0.24), 'blue_l' if i == 0 else 'bamboo', bevel=0.02, seg=2, name='cloth-stripe')
    rbox(0.26, 1.24, 0.5, (0.5, -0.02, 0.26), 'kraft', bevel=0.02, seg=2, name='cloth-band')


def r_soap_refill():
    """补充装洗手液：自立袋。"""
    wedge(-0.6, 0.6, (-0.3, 0.3), (-0.06, 0.06), 0, 1.5, 'sky', bevel=0.07, name='pouch')
    rbox(1.2, 0.14, 0.12, (0, 0, 1.52), 'blue_l', bevel=0.04, name='pouch-seal')
    cyl(0.1, 0.26, (0.36, 0, 1.66), 'white', bevel=0.02, verts=32, name='pouch-spout')
    cyl(0.13, 0.12, (0.36, 0, 1.82), 'blue', bevel=0.03, verts=32, name='pouch-cap')
    rbox(0.7, 0.03, 0.6, (0, -0.215, 0.72), 'white', bevel=0.08, rot=(-9, 0, 0), name='pouch-label')
    ball(0.16, (0, -0.25, 0.74), 'blue', scale=(0.85, 0.3, 1.1), name='pouch-drop')


def r_tumbler():
    """不锈钢随行杯。"""
    cone(0.4, 1.5, (0, 0, 0.75), 'steel', r2=0.5, name='tumbler')
    cone(0.435, 0.5, (0, 0, 0.72), 'navy', r2=0.468, name='tumbler-grip')
    cyl(0.53, 0.2, (0, 0, 1.58), 'navy', bevel=0.05, name='tumbler-lid')
    rbox(0.26, 0.16, 0.1, (0, -0.3, 1.7), 'blue', bevel=0.04, name='tumbler-slider')


def r_tote():
    """可折叠购物袋：一只帆布袋和折好的小包。"""
    wedge(-0.7, 0.7, (-0.22, 0.22), (-0.09, 0.09), 0, 1.3, 'leaf', bevel=0.06, name='tote')
    for y in (-0.045, 0.045):  # 提手是半露的环，下半圈藏在袋身里
        torus(0.3, 0.035, (0, y, 1.26), 'green_d', rot=(90, 0, 0), name='tote-handle')
    rbox(0.46, 0.03, 0.46, (0, -0.19, 0.6), 'white', bevel=0.1, rot=(-5, 0, 0), name='tote-mark')
    g = Group('folded')
    rbox(0.5, 0.36, 0.3, (0, 0, 0.15), 'green_d', bevel=0.09, seg=4, name='tote-folded')
    rbox(0.08, 0.38, 0.32, (0, 0, 0.15), 'white', bevel=0.02, seg=2, name='tote-strap')
    g.place((0.9, -0.55, 0), rz=-20)
    contact_shadow(g)


def r_cutlery():
    """竹纤维餐具套装：收纳袋和餐具。"""
    rbox(1.0, 0.16, 1.5, (0, 0.1, 0.75), 'cream', bevel=0.06, rot=(8, 0, 0), name='pouch')
    rbox(1.0, 0.18, 0.5, (0, 0.03, 0.34), 'kraft', bevel=0.05, rot=(8, 0, 0), name='pouch-pocket')
    # 叉
    rbox(0.09, 0.05, 1.0, (-0.28, -0.08, 0.95), 'bamboo', bevel=0.02, name='fork-handle')
    rbox(0.24, 0.05, 0.2, (-0.28, -0.1, 1.5), 'bamboo', bevel=0.03, name='fork-neck')
    for dx in (-0.09, 0, 0.09):
        rbox(0.045, 0.05, 0.3, (-0.28 + dx, -0.1, 1.72), 'bamboo', bevel=0.015, seg=2, name='fork-tine')
    # 勺
    rbox(0.09, 0.05, 1.0, (0.02, -0.08, 0.95), 'bamboo', bevel=0.02, name='spoon-handle')
    ball(0.17, (0.02, -0.1, 1.6), 'bamboo', scale=(1, 0.28, 1.4), name='spoon-bowl')
    # 筷
    for dx in (0.26, 0.37):
        rbox(0.055, 0.05, 1.5, (dx, -0.08, 1.12), 'bamboo', bevel=0.02, seg=2, name='chopstick')


def r_sapling():
    """捐种一棵树苗：盆里的小苗。"""
    cone(0.42, 0.6, (0, 0, 0.3), 'kraft', r2=0.56, name='pot')
    cyl(0.6, 0.1, (0, 0, 0.62), 'kraft', bevel=0.03, name='pot-rim')
    cyl(0.5, 0.04, (0, 0, 0.66), 'coffee', bevel=0.01, name='soil')
    cyl(0.05, 0.9, (0, 0, 1.1), 'green_d', bevel=0.02, verts=24, name='stem')
    for sx, z, r in ((-1, 1.25, 0.32), (1, 1.45, 0.36), (-1, 1.7, 0.26)):
        b = ball(r, (sx * r * 0.95, 0, z), 'leaf', scale=(1.25, 0.3, 0.62), name='leaf')
        b.rotation_euler = (0, math.radians(-sx * 26), 0)
    ball(0.16, (0, 0, 1.6), 'green', scale=(0.7, 0.5, 1.2), name='bud')


def r_books():
    """为乡村图书角捐书：一摞书。"""
    for i, (mat, w, rz) in enumerate((('blue', 1.5, 4), ('amber', 1.3, -8), ('sky', 1.4, 6))):
        g = Group('book')
        rbox(w, 1.05, 0.26, (0, 0, 0.13), mat, bevel=0.03, name='book-cover')
        rbox(w - 0.06, 1.0, 0.17, (0.035, -0.035, 0.13), 'white', bevel=0.015, seg=2, name='book-pages')
        g.place((0, 0, i * 0.27), rz=rz)
        if i == 0:
            contact_shadow(g)
    g = Group('open')
    rbox(0.14, 1.0, 1.36, (0, 0, 0.68), 'green', bevel=0.03, name='book-stand')
    rbox(0.09, 0.95, 1.3, (0, -0.03, 0.68), 'white', bevel=0.015, seg=2, name='book-stand-pages')
    g.place((1.05, 0.1, 0), rz=-20, ry=-9)
    contact_shadow(g)


def r_river():
    """支持河道清洁行动：水滴和水面。"""
    cyl(0.95, 0.12, (0, 0, 0.06), 'blue_l', bevel=0.05, name='pond')
    torus(0.52, 0.035, (0, 0, 0.125), 'sky', name='ripple')
    torus(0.78, 0.03, (0, 0, 0.125), 'sky', name='ripple')
    ball(0.5, (0, 0, 0.92), 'blue', name='drop')
    cone(0.43, 0.72, (0, 0, 1.52), 'blue', r2=0.02, name='drop-tip')
    ball(0.13, (-0.2, -0.38, 1.02), 'white', scale=(0.7, 0.4, 1.3), name='drop-shine')
    b = ball(0.26, (0.82, -0.3, 0.2), 'leaf', scale=(1.4, 0.7, 0.18), name='river-leaf')
    b.rotation_euler = (0, 0, math.radians(30))


REWARD_MODELS = {
    'r01': r_coupon_shop, 'r02': r_coupon_outdoor, 'r03': r_laundry, 'r04': r_coffee, 'r05': r_coffee_two, 'r06': r_pour_over,
    'r07': r_basket, 'r08': r_fresh, 'r09': r_free_ship, 'r10': r_trash_bags, 'r11': r_dishcloths, 'r12': r_soap_refill,
    'r13': r_tumbler, 'r14': r_tote, 'r15': r_cutlery, 'r16': r_sapling, 'r17': r_books, 'r18': r_river,
}


def reward_scene(fn):
    def scene():
        # 自己成组并画过阴影的（多件组合）直接调用；单件的包一层，统一转个角度
        if fn in (r_coupon_shop, r_coupon_outdoor, r_coffee, r_coffee_two, r_free_ship, r_trash_bags, r_books):
            fn()
        elif fn in (r_pour_over, r_tote):
            put(fn, 'reward', rz=-10)
        else:
            put(fn, 'reward', rz=-14)
    return scene


# 机位：默认是略俯视的三分之二侧面；CAM_FRONT 更低、更正，接近包装实物照片的角度
CAM_FRONT = (0.8, -1.5, 0.3)
CAM_TRACK = (0.72, -1.5, 0.2)  # 和实物照片差不多的机位：几乎平视，略微偏右
CAM_SIDE = (0.2, -1.5, 0.13)  # 几乎正侧面，只带一点车顶和车头
CAM_FACE = (0.28, -1.5, 0.16)  # 头像：几乎正面，略微偏右、略微俯视
CAM_LOW = (0.8, -1.5, 0.42)  # 比默认机位低一些，接近站在车尾看的视角
# 街道场景：等轴测俯视，画面铺满，不透明。STREET_VIEW 是固定取景（看向哪里、画面横向多少个单位）
CAM_STREET = (-1, -1.12, 1.02)
# 网点详情页：街景上方压着一张浮动卡、下方被面板盖住一条，所以取景比主体建筑宽一些，建筑落在画面中间偏下
STREET_VIEW = {'target': (2.4, 3.6, 4.7), 'scale': 24.7}
TRACK_VIEW = {'target': (-5.1, 6.7, 2.0), 'scale': 27.5}  # 追踪场景：取景更宽，把家和网点都放进画面

SCENES = {
    'ticket': (s_ticket, 560, 560),
    'bell': (s_bell, 560, 560),
    'trophy': (s_trophy, 560, 560),
    'megaphone': (s_megaphone, 560, 560),
    'shield': (s_shield, 560, 560),
    'gear': (s_gear, 560, 560),
    'heart': (s_heart, 560, 560),
    # 名称: (构建函数, 宽, 高)
    'bag': (s_bag, 560, 560, CAM_LOW),
    'bag-white': (s_bag_white, 560, 560, CAM_LOW),
    'van': (s_van, 560, 560),
    'locker': (s_locker, 560, 560),
    'store': (s_store, 560, 560),
    'store-hero': (s_store, 1000, 840),  # 商家端总览顶部的大图
    'station': (s_station, 560, 560),
    'recycle': (s_recycle, 560, 560),
    'post': (s_post, 560, 560),
    'pack-bag': (s_pack_bag, 560, 560, CAM_LOW),
    'pack-track': (s_pack_track, 640, 800, CAM_LOW),
    'deposit-bag': (s_deposit_bag, 640, 800, CAM_LOW),
    'avatar': (s_avatar, 480, 480, CAM_FACE),
    'deposit-free': (s_deposit_free, 560, 560, CAM_LOW),
    'deposit-paid': (s_deposit_paid, 560, 560, CAM_LOW),
    'deposit-hero': (s_deposit_hero, 800, 640, CAM_LOW),
    **{f'track-{k}-{w}': (track_scene(k, w), 1170, 1080, CAM_STREET, TRACK_VIEW) for k in ('station', 'locker', 'recycle', 'store', 'post') for w in ('home', 'station')},
    'courier': (s_courier, 560, 800, CAM_LOW),
    'street-station': (s_street_station, 1170, 1080, CAM_STREET, STREET_VIEW),
    'street-locker': (s_street_locker, 1170, 1080, CAM_STREET, STREET_VIEW),
    'street-recycle': (s_street_recycle, 1170, 1080, CAM_STREET, STREET_VIEW),
    'street-store': (s_street_store, 1170, 1080, CAM_STREET, STREET_VIEW),
    'street-post': (s_street_post, 1170, 1080, CAM_STREET, STREET_VIEW),
    'phone': (s_phone, 560, 560),
    'coins': (s_coins, 560, 560),
    'pin': (s_pin, 560, 560),
    'tree': (s_tree, 560, 560),
    'gift': (s_gift, 560, 560),
    'scan': (s_scan, 560, 560),
    'clipboard': (s_clipboard, 560, 560),
    'chart': (s_chart, 560, 560),
    'wallet': (s_wallet, 560, 560),
    'clean': (s_clean, 560, 560),
    'consumer': (s_consumer, 560, 560),
    'bags': (s_bags, 800, 640),
    'return': (s_return, 800, 640),
    'reward': (s_reward, 800, 640),
    'hero-home': (s_hero_home, 1040, 720),
    'hero-merchant': (s_hero_merchant, 1040, 720),
    'hero-courier': (s_hero_courier, 1040, 720),
    'truck': (s_truck, 1040, 720),
    'truck-open': (s_truck_open, 1200, 900, CAM_LOW),
    'truck-side': (s_truck_side, 1600, 800, CAM_SIDE),
}


SCENES.update({f'reward-{k}': (reward_scene(fn), 560, 560) for k, fn in REWARD_MODELS.items()})


# ---------- 灯光、机位、渲染 ----------
def aim(ob, target):
    ob.rotation_euler = (Vector(target) - ob.location).to_track_quat('-Z', 'Y').to_euler()


def setup(w, h, cam_dir=(0.8, -1.5, 0.6)):
    global GROUP, FAKE_SHADOWS
    GROUP = None
    FAKE_SHADOWS = True
    MATS.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = int(os.environ.get('SAMPLES', 96))
    sc.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:  # 没有可用显卡时用 CPU
        print('GPU unavailable, using CPU:', e)
        sc.cycles.device = 'CPU'
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'

    world = bpy.data.worlds.new('world')
    try:
        world.use_nodes = True
    except Exception:
        pass
    sc.world = world
    bg = next((n for n in world.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg:
        bg.inputs['Color'].default_value = (1, 1, 1, 1)
        bg.inputs['Strength'].default_value = 0.62

    # 光从左上来（和界面里其他图一致），右侧补光，背后勾边
    for name, loc, energy, size in [('key', (-3.5, -4.5, 13), 2300, 7), ('fill', (9, -6, 3.5), 560, 8), ('rim', (3, 9, 7), 700, 6)]:
        light = bpy.data.lights.new(name, 'AREA')
        light.energy = energy
        light.size = size
        if name != 'key':  # 只让主光投影，地面上只有一处干净的接触阴影
            try:
                light.cycles.cast_shadow = False
            except Exception:
                light.use_shadow = False
        ob = bpy.data.objects.new(name, light)
        sc.collection.objects.link(ob)
        ob.location = loc
        aim(ob, (0, 0, 0.8))

    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.location = Vector(cam_dir).normalized() * 40
    aim(cam, (0, 0, 0))
    sc.camera = cam
    return sc, cam


def frame(sc, cam, margin=1.17):
    """把正交相机对准全部物件并留边。"""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    rot = cam.matrix_world.to_3x3()
    right, up = rot @ Vector((1, 0, 0)), rot @ Vector((0, 1, 0))
    us, vs = [], []
    for ob in sc.objects:
        if ob.type != 'MESH' or ob.name.startswith('shadow'):  # 阴影向外渐隐，不参与取景
            continue
        ev = ob.evaluated_get(dg)
        for c in ev.bound_box:
            p = ev.matrix_world @ Vector(c)
            us.append(p.dot(right))
            vs.append(p.dot(up))
    cu, cv = (min(us) + max(us)) / 2, (min(vs) + max(vs)) / 2
    cam.location += right * (cu - cam.location.dot(right)) + up * (cv - cam.location.dot(up))
    aspect = sc.render.resolution_x / sc.render.resolution_y
    du, dv = max(us) - min(us), max(vs) - min(vs)
    # 正交相机的 ortho_scale 对应画面较长的那条边：横图按宽算，竖图按高算
    cam.data.ortho_scale = (max(du, dv * aspect) if aspect >= 1 else max(du / aspect, dv)) * margin


def render(name):
    fn, w, h, *view = SCENES[name]
    fixed = view.pop() if view and isinstance(view[-1], dict) else None
    sc, cam = setup(w, h, *view)
    fn()
    if fixed:  # 固定取景的整幅场景
        sc.render.film_transparent = False
        cam.location = Vector(fixed['target']) + Vector(view[0]).normalized() * 60
        aim(cam, fixed['target'])
        cam.data.ortho_scale = fixed['scale']
        cam.data.clip_end = 300
    else:
        frame(sc, cam)
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    os.makedirs(OUT, exist_ok=True)
    for n in args or list(SCENES):
        render(n)
