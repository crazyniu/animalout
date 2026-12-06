"""One metric, sRGB paint sheet for the field, sand, grass and pond."""
from math import cos, pi, sin
from random import Random

import bpy
import numpy as np
import OpenImageIO as oiio
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from game_camera import EDGE, PAD_M, PAD_R, ROAD, footprint
from meadow_layout import entrance, house_origin, house_scale, pads, pond_circles

# 场地（牛站的那块草地）：和外面是同一片草，只是修剪过，绿一点、深一点（色相往外面的黄绿靠，不再是一块冷绿的垫子）。
# 深浅两种草色的方格，像球场上来回剪出来的格子：深格的草纹竖着、浅格的横着；格和格之间一道浅浅的暗缝，
# 一眼看清一格一格（不画亮格线，亮线像界面上的网格，和场景不是一回事）。上面有草叶和深浅不匀；
# 边上一圈草稍深，边沿不齐、有草叶探到沙路上
CELL_A, CELL_B, CELL_GAP = "8BC437", "A0D347", "70AE2C"
PAD_FILL, PAD_EDGE = "92C83C", "6EA92B"
PAD_BLADE, PAD_TIP = "72B02A", "C4E662"
GAP_W = .05


SIZE = (2048,4096)
PIXEL = 21 / SIZE[0]
BAKE_HEIGHT = 1-40/SIZE[1]


def bounds(w,h):
    """地面铺多大：游戏相机在 21:9 的手机上（比测试机上下各多 90 像素）看得到的范围再留一点，最少照原来的大小"""
    from game_camera import unprojector
    ground = unprojector(w,h)
    (x0,y1),(x1,_),(_,y0) = ground(0,-90),ground(1080,-90),ground(0,2430)
    return (min(-4.5,x0-.6),max(w+4.5,x1+.6),min(-h-10.5,y0-.8),max(11.5,y1+.8))


def rgb(hex_color):
    return np.frombuffer(bytes.fromhex(hex_color),dtype=np.uint8).astype(np.float32)/255


def smooth(lo,hi,x):
    v = np.clip((x-lo)/(hi-lo),0,1)
    return v*v*(3-2*v)


def mix(a,b,t):
    return a+(b-a)*t[...,None]


def field_sdf(x,y,w,h,r):
    dx = np.abs(x-w/2)-(w/2-r)
    dy = np.abs(y+h/2)-(h/2-r)
    return np.hypot(np.maximum(0,dx),np.maximum(0,dy))+np.minimum(np.maximum(dx,dy),0)-r


def rrect_sdf(x,y,x0,x1,y0,y1,r):
    dx = np.abs(x-(x0+x1)/2)-((x1-x0)/2-r)
    dy = np.abs(y-(y0+y1)/2)-((y1-y0)/2-r)
    return np.hypot(np.maximum(0,dx),np.maximum(0,dy))+np.minimum(np.maximum(dx,dy),0)-r


def paddock_sdf(x,y,w,h):
    """场地：比格子四边各多 PAD_M，四角圆角 PAD_R（不是方方正正的棋盘）；游戏里牛的出场路线按同一形状（world3d.ts）"""
    return rrect_sdf(x,y,-PAD_M,w+PAD_M,-h-PAD_M,PAD_M,PAD_R)


def path_sdf(x,y,w):
    (ax,ay),(bx,by) = entrance(w)
    dx,dy = x-ax,y-ay
    t = np.clip(dx*.6+dy*.8,0,np.hypot(bx-ax,by-ay))
    lane = np.hypot(dx-t*.6,dy-t*.8)-.65
    apron = np.hypot(x-bx,y-by)-.90
    return np.minimum(lane,apron)


def outer_sdf(x,y,w,h):
    ring = paddock_sdf(x,y,w,h)-ROAD
    path = path_sdf(x,y,w)
    fillet = np.maximum(.5-np.abs(ring-path),0)
    return np.minimum(ring,path)-fillet*fillet/2


def pond_sdf(x,y,h,w=12):
    return np.minimum.reduce([np.hypot(x-cx,y-cy)-r for cx,cy,r in pond_circles(h,w)])


def value_noise(x,y,period,rng):
    a,b = x/period,y/period
    ix,iy = np.floor(a).astype(int),np.floor(b).astype(int)
    u,v = smooth(0,1,a-ix).astype('f'),smooth(0,1,b-iy).astype('f')
    lattice = rng.uniform(-1,1,(int(iy.max()-iy.min())+2,int(ix.max()-ix.min())+2)).astype('f')
    ix,iy = ix-ix.min(),iy-iy.min()
    low = lattice[iy,ix]*(1-u)+lattice[iy,ix+1]*u
    high = lattice[iy+1,ix]*(1-u)+lattice[iy+1,ix+1]*u
    return low*(1-v)+high*v


class Brush:
    def __init__(self,canvas,xx,yy):
        self.canvas,self.xx,self.yy = canvas,xx.ravel(),yy.ravel()

    def dab(self,x,y,r,color,shape,opacity=1):
        i,j = self.xx.searchsorted([x-r-PIXEL,x+r+PIXEL])
        a,b = self.yy.searchsorted([y-r-PIXEL,y+r+PIXEL])
        dx,dy = self.xx[None,i:j]-x,self.yy[a:b,None]-y
        alpha = (1-smooth(-PIXEL/2,PIXEL/2,shape(dx,dy)))*opacity
        area = self.canvas[a:b,i:j]
        area += (color-area)*alpha[...,None]

    def circle(self,x,y,r,color,opacity=1):
        self.dab(x,y,r,color,lambda dx,dy: np.hypot(dx,dy)-r,opacity)

    def blade(self,x,y,angle,length,color="97BE17",tip="C6DD3A",width=.010,opacity=1):
        ux,uy = sin(angle),cos(angle)
        def stroke(dx,dy):
            t = np.clip(dx*ux+dy*uy,0,length)
            return np.hypot(dx-t*ux,dy-t*uy)-width*(1-.60*t/length)
        self.dab(x,y,length+.02,rgb(color),stroke,opacity)
        self.circle(x+ux*length*.88,y+uy*length*.88,width*.6,rgb(tip),opacity)

    def flower(self,x,y,petals,pollen):
        def scallops(dx,dy):
            a = np.arctan2(dy,dx)
            return np.hypot(dx,dy)-.117*(.47+.53*(.5+.5*np.cos(7*a))**.48)
        self.dab(x+.014,y-.022,.122,rgb("7F9C23"),scallops,.36)
        self.dab(x,y,.122,rgb(petals),scallops)
        self.circle(x,y,.037,rgb(pollen))


def paddock_grass(brush,xx,yy,w,h,rng):
    """场地上的草：每格几撮草叶（和外面草地同一种画法，颜色跟着场地），边上一圈草叶探到沙路上"""
    for iy in range(h):
        for ix in range(w):
            for _ in range(rng.choice((3,3,4,5))):
                x,y = ix+rng.uniform(.10,.90),-iy-rng.uniform(.10,.90)
                tilt = rng.uniform(-.2,.2)
                # 多数是深一点的草叶，隔几撮有一撮浅的（新冒出来的嫩草）
                color,tip = (PAD_TIP,"DDF28A") if rng.random()<.28 else (PAD_BLADE,PAD_TIP)
                for a in (-.55,0,.55)[rng.randrange(2):]:
                    brush.blade(x,y,tilt+a,rng.uniform(.09,.16),color,tip,.011,.8)
    # 边沿：沿圆角矩形一圈，每隔一小段一撮，朝外
    x0,x1,y0,y1,r = -PAD_M,w+PAD_M,-h-PAD_M,PAD_M,PAD_R
    straight = [((x0+r,y1),(x1-r,y1),0),((x1,y1-r),(x1,y0+r),pi/2),((x1-r,y0),(x0+r,y0),pi),((x0,y0+r),(x0,y1-r),-pi/2)]
    sites = []
    for (ax,ay),(bx,by),out in straight:
        n = int(((bx-ax)**2+(by-ay)**2)**.5/.16)
        sites += [(ax+(bx-ax)*(i+rng.random())/n,ay+(by-ay)*(i+rng.random())/n,out) for i in range(n)]
    for j,(cx,cy) in enumerate([(x1-r,y1-r),(x1-r,y0+r),(x0+r,y0+r),(x0+r,y1-r)]):
        n = int(r*pi/2/.16)
        for i in range(n):
            a = j*pi/2+(i+rng.random())/n*pi/2
            sites.append((cx+r*sin(a),cy+r*cos(a),a))
    for x,y,out in sites:
        inset = rng.uniform(.0,.05)
        x,y = x-sin(out)*inset,y-cos(out)*inset
        for a in (-.6,0,.6)[rng.randrange(2):]:
            brush.blade(x,y,out+a+rng.uniform(-.25,.25),rng.uniform(.07,.13),PAD_EDGE,PAD_BLADE,.013)


def decorate(canvas,xx,yy,w,h,objects,fences):
    rng = Random(7921)
    brush = Brush(canvas,xx,yy)
    lawn = (outer_sdf(xx,yy,w,h)>.09) & (pond_sdf(xx,yy,h,w)>.16)
    sand = (outer_sdf(xx,yy,w,h)<-.065) & (paddock_sdf(xx,yy,w,h)>.07)
    def positions(mask):
        rows,cols = np.where(mask)
        order = np.random.default_rng(4213).permutation(len(rows))
        for i in order:
            yield float(xx[0,cols[i]]),float(yy[rows[i],0])
    tuft_sites = positions(lawn & (outer_sdf(xx,yy,w,h)>.22) & (pond_sdf(xx,yy,h,w)>.30))
    for _ in range(1100):
        x,y = next(tuft_sites)
        tilt = rng.uniform(-.15,.15)
        for a in (-.53,0,.53):
            brush.blade(x,y,tilt+a,rng.uniform(.10,.16))
    # 场地上的草用自己的随机序列：外面的花、石子摆在哪不跟着变
    paddock_grass(brush,xx,yy,w,h,Random(5519))
    pebbles = positions(sand)
    colors = ["FCE6BE"]*196+["D9A35E"]*84
    rng.shuffle(colors)
    for color in colors:
        x,y = next(pebbles)
        r = rng.uniform(.02,.045)
        brush.circle(x+PIXEL,y-PIXEL,r,rgb("B78B54"),.48)
        brush.circle(x,y,r,rgb(color))
    # Only use visible meadow. Exclude the full crown footprint at flower scale.
    # 花只撒在相机看得到的那块梯形里（game_camera.py）
    ymin,ymax,h0,h1,cx = footprint(w,h)
    half = h0+(yy-ymin)/(ymax-ymin)*(h1-h0)
    allowed = lawn & (np.abs(xx-cx)<half-.07) & (yy>ymin+.08) & (yy<ymax-.08)
    for name,x,y,z,size,angle in objects:
        radius = ({"tree_round_a":1.17,"tree_round_b":.90,"tree_round_c":.89,
                   "pine_a":.95,"pine_b":.808,"bush":.55,"bush_flowering":.55,
                   "rock_a":.30,"rock_b":.25,"milk_can":.16,"hay_round":.71,"bush_berries":.55,
                   "mushrooms":.40,"grass_tuft":.24,"sunflowers":.30,"trough":.65,"stump":.36}[name])*size
        allowed &= (xx-x)**2+(yy-y)**2 > (radius+.09)**2
    hx,hy = house_origin(w,h)
    hs = house_scale(w,h)
    dx,dy = xx-hx,yy-hy
    allowed &= (np.abs(.8*dx-.6*dy)>2.58*hs) | (np.abs(.6*dx+.8*dy)>2.15*hs)
    for a,b,*_ in fences:
        vx,vy = b[0]-a[0],b[1]-a[1]
        t = np.clip(((xx-a[0])*vx+(yy-a[1])*vy)/(vx*vx+vy*vy),0,1)
        allowed &= (xx-a[0]-t*vx)**2+(yy-a[1]-t*vy)**2>.15**2
    def clear(x,y):
        i,j = xx.ravel().searchsorted(x),yy.ravel().searchsorted(y)
        return 0<=i<SIZE[0] and 0<=j<SIZE[1] and allowed[j,i]
    anchors = [(x,y) for _,x,y,*_ in objects]+[entrance(w)[1]]*4+[(.2,-h-3.2)]*4
    centers,flowers = [],[]
    while len(centers)<30:
        ax,ay = rng.choice(anchors)
        a,r = rng.uniform(0,2*pi),rng.uniform(.8,2.5)
        x,y = ax+r*cos(a),ay+r*sin(a)
        if not clear(x,y) or any((x-u)**2+(y-v)**2<.83**2 for u,v in centers):
            continue
        count = rng.randint(3,5)
        drift = []
        for _ in range(320):
            a,r = rng.uniform(0,2*pi),.48*rng.random()**.72
            u,v = x+r*cos(a),y+r*sin(a)
            if clear(u,v) and all((u-p)**2+(v-q)**2>.215**2 for p,q in drift):
                drift.append((u,v))
                if len(drift)==count:
                    break
        if len(drift)==count:
            centers.append((x,y))
            flowers.extend(drift)
    n = len(flowers)
    pink,yellow = round(.12*n),round(.08*n)
    varieties = ([("FF8DB3","FFE3EC")]*pink+[("FFE047","F5A623")]*yellow+
                 [("FFFFFF","FFC83A")]*(n-pink-yellow))
    rng.shuffle(varieties)
    for (x,y),(petals,pollen) in zip(flowers,varieties):
        brush.flower(x,y,petals,pollen)
    for (x,y,r),angle in zip(pads(h,w),(.43,-.27,.17)):
        def ripple(dx,dy):
            u,v = dx*cos(angle)+dy*sin(angle),-dx*sin(angle)+dy*cos(angle)
            return np.abs(np.hypot(u,v*1.33)-(r+.11))-.008
        brush.dab(x,y,r+.13,rgb("7FD7EE"),ripple,.63)


def paint(w,h,objects,fences,directory):
    xmin,xmax,ymin,ymax = bounds(w,h)
    nx,ny = SIZE
    xx = (xmin+(np.arange(nx,dtype='f')+.5)*(xmax-xmin)/nx)[None,:]
    yy = (ymin+(np.arange(ny,dtype='f')+.5)*(ymax-ymin)/ny)[:,None]
    rng = np.random.default_rng(84)
    large = value_noise(xx,yy,5,rng)
    mid = value_noise(xx,yy,.8,rng)
    grain = rng.uniform(-1,1,(ny,nx)).astype('f')
    canvas = rgb("B2D12E")*(1+.07*large+.04*mid+.015*grain)[...,None]
    canvas[:,:,0] += .012*large
    canvas[:,:,2] -= .010*large
    field = paddock_sdf(xx,yy,w,h)
    # 环道外沿弯弯曲曲的，不是一条直线
    wobble = value_noise(xx,yy,2.2,rng)
    outside = outer_sdf(xx,yy,w,h)+.05*wobble+.025*mid
    inner_distance = np.maximum(0,field)
    edge = np.minimum(inner_distance,-outside)
    road = mix(rgb("F9C676"),rgb("FDD188"),smooth(.10,.50,edge))
    road = mix(rgb("E9A95C"),road,smooth(0,.10,edge))
    road *= (1+.02*grain)[...,None]
    canvas = mix(canvas,rgb("9EC21E"),1-smooth(.025,.048,np.maximum(outside,0)))
    canvas = mix(canvas,road,1-smooth(-PIXEL,PIXEL,outside))
    gx,gy = xx+0*yy,-yy+0*xx
    ix,iy = np.floor(gx),np.floor(gy)
    in_grid = (ix>=0)&(ix<w)&(iy>=0)&(iy<h)
    dark = ((ix+iy)%2)==0
    tile = np.where(dark[...,None],rgb(CELL_A),rgb(CELL_B))
    tile = np.where(in_grid[...,None],tile,rgb(PAD_FILL))
    # 草纹：细细的一道道深浅，深格竖着、浅格横着（来回剪出来的）；外加和外面草地一样的大块、小块深浅不匀
    comb_v = value_noise(xx*9,yy*.9,.5,rng)
    comb_h = value_noise(xx*.9,yy*9,.5,rng)
    comb = np.where(dark,comb_v,comb_h)*in_grid
    tile = tile*(1+.030*comb+.045*large+.035*mid+.014*grain)[...,None]
    # 格缝：离最近的整数线近的地方暗一道，边是软的；每格中间略亮一点，像一块块鼓起来的草皮
    fx,fy = gx-ix,gy-iy
    near = np.minimum(np.minimum(fx,1-fx),np.minimum(fy,1-fy))
    framed = (gx>-GAP_W)&(gx<w+GAP_W)&(gy>-GAP_W)&(gy<h+GAP_W)
    tile = mix(tile,rgb(CELL_GAP),(1-smooth(GAP_W*.2,GAP_W*1.5,near))*framed*.55)
    tile = tile*(1+.030*smooth(.08,.40,near)*in_grid)[...,None]
    # 边沿不齐（一小段一小段的起伏），靠边一圈草稍深，和沙路分得开
    ragged = field+.030*value_noise(xx,yy,.21,rng)+.012*mid
    tile = mix(rgb(PAD_EDGE)*(1+.03*mid)[...,None],tile,smooth(0,.11,-ragged))
    canvas = mix(canvas,tile,1-smooth(-PIXEL*.7,PIXEL*.7,ragged))
    pond = pond_sdf(xx,yy,h,w)
    water = mix(rgb("42B2DC"),rgb("5FC9E9"),smooth(-.60,0,pond))
    water = mix(water,rgb("C4F0F8"),smooth(-.068,-.055,pond))
    canvas = mix(canvas,rgb("84B533"),1-smooth(.112,.132,pond))
    canvas = mix(canvas,water,1-smooth(-.006,.006,pond))
    decorate(canvas,xx,yy,w,h,objects,fences)
    pixels = np.uint8(np.clip(canvas*255+.5,0,255))
    path = directory/"ground_albedo.png"
    out = oiio.ImageOutput.create(str(path))
    out.open(str(path),oiio.ImageSpec(nx,ny,3,oiio.UINT8))
    out.write_image(np.ascontiguousarray(pixels[::-1]))
    out.close()
    return bpy.data.images.load(str(path)),pixels


def ground_mesh(w,h,image):
    xmin,xmax,ymin,ymax = bounds(w,h)
    def rounded(x0,x1,y0,y1,r):
        corners = [(x1-r,y1-r),(x0+r,y1-r),(x0+r,y0+r),(x1-r,y0+r)]
        return [(cx+r*cos((j+i/16)*pi/2),cy+r*sin((j+i/16)*pi/2))
                for j,(cx,cy) in enumerate(corners) for i in range(17)]
    def circle(x,y,r):
        return [(x+r*cos(i*pi/32),y+r*sin(i*pi/32)) for i in range(64)]
    a,b = entrance(w)
    off = (.8*.65,-.6*.65)
    outlines = [[(xmin,ymin),(xmax,ymin),(xmax,ymax),(xmin,ymax)],
                rounded(-PAD_M,w+PAD_M,-h-PAD_M,PAD_M,PAD_R),rounded(-EDGE,w+EDGE,-h-EDGE,EDGE,PAD_R+ROAD),
                [(a[0]-off[0],a[1]-off[1]),(a[0]+off[0],a[1]+off[1]),
                 (b[0]+off[0],b[1]+off[1]),(b[0]-off[0],b[1]-off[1])],circle(*b,.90)]
    points,edges = [],[]
    for contour in outlines:
        k = len(points)
        points.extend(map(Vector,contour))
        edges.extend((k+i,k+(i+1)%len(contour)) for i in range(len(contour)))
    xy,_,tri,*_ = delaunay_2d_cdt(points,edges,[],0,1e-6)
    vertices,faces,lookup,levels = [],[],{},{}
    def index(i,z):
        key = (i,z)
        if key not in lookup:
            lookup[key] = len(vertices)
            vertices.append((*xy[i],z))
        return lookup[key]
    for face in tri:
        x,y = sum((xy[i] for i in face),Vector((0,0)))/len(face)
        z = .03 if paddock_sdf(x,y,w,h)<0 else .015 if outer_sdf(x,y,w,h)<0 else 0
        faces.append([index(i,z) for i in face])
        for a,b in zip(face,face[1:]+face[:1]):
            key = tuple(sorted((a,b)))
            if key in levels and levels[key]!=z:
                old = levels[key]
                faces.append([index(a,old),index(b,old),index(b,z),index(a,z)])
            levels[key]=z
    mesh = bpy.data.meshes.new("Meadow surface")
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    paint_uv = mesh.uv_layers.new(name="PaintUV")
    for loop in mesh.loops:
        x,y,_ = vertices[loop.vertex_index]
        paint_uv.uv[loop.index].vector = ((x-xmin)/(xmax-xmin),(y-ymin)/(ymax-ymin))
    uv = mesh.uv_layers.new(name="BakeUV")
    paint_uv = mesh.uv_layers["PaintUV"]
    mesh.uv_layers.active = uv
    uv.active_render = True
    # The horizontal surfaces share a world-aligned chart. Each 15 mm
    # vertical riser has its own non-degenerate chart in the last 40 rows.
    risers = [face for face in mesh.polygons if abs(face.normal.z)<.1]
    spans = [(mesh.vertices[f.vertices[0]].co-mesh.vertices[f.vertices[1]].co).length for f in risers]
    density = (SIZE[0]-16-4*len(risers))/sum(spans)
    px = 8
    for f,span in zip(risers,spans):
        width = span*density
        for loop,(u,v) in zip(f.loop_indices,[(px,4070),(px+width,4070),(px+width,4086),(px,4086)]):
            uv.uv[loop].vector = (u/SIZE[0],v/SIZE[1])
        px += width+4
    for f in mesh.polygons:
        if abs(f.normal.z)>.1:
            for loop in f.loop_indices:
                u,v = paint_uv.uv[loop].vector
                uv.uv[loop].vector = (u,v*BAKE_HEIGHT)
    obj = bpy.data.objects.new(mesh.name,mesh)
    bpy.context.collection.objects.link(obj)
    mat = bpy.data.materials.new("Painted ground")
    mat.use_nodes = True
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    source_uv = mat.node_tree.nodes.new("ShaderNodeUVMap")
    source_uv.uv_map = "PaintUV"
    mat.node_tree.links.new(source_uv.outputs["UV"],tex.inputs["Vector"])
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 1
    bsdf.inputs["Specular IOR Level"].default_value = 0
    mat.node_tree.links.new(tex.outputs["Color"],bsdf.inputs["Base Color"])
    mesh.materials.append(mat)
    return obj
