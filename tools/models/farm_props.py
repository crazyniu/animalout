"""Clay models shared by the game asset library and the baked pasture."""
from math import atan2, cos, pi, radians, sin, sqrt
from random import Random

import bpy

from mathutils import Vector, noise
from clay import Clay, crown_uv, metaballs, tint
from geometry import linear_color
from meadow_layout import pads, shore


def round_tree(name):
    m = Clay()
    tall = name.endswith("b")
    m.lathe((0,0,0),[(0,.24,.23),(.05,.245,.235),(.14,.20,.20),
            (.70,.165,.165),(1,.14,.14)],"9A6334",20)
    if tall:
        balls = [(0,0,1.40,.79),(-.14,.035,2.21,.70),(.07,-.04,2.95,.61)]
        extent = (1.70,.94,3.10)
    else:
        balls = [(0,0,1.75,.85)]
        for j,(r,z) in enumerate([(.64,1.58),(.55,1.90),(.62,1.45),(.60,1.74)]):
            a = .29+j*pi/2
            balls.append((.60*cos(a),.60*sin(a),z,r))
        balls += [(-.32,-.06,2.35,.5),(.32,.12,2.35,.5)]
        extent = (2.20,.91,2.80)
    metaballs(m,balls,extent,"8CC63F",900)
    lo,mid,hi = [Vector(linear_color(c)) for c in ("78B43A","8CC63F","A2D24C")]
    def paint(role,p,col):
        if role!="8CC63F":
            return col
        t = (p.z-extent[1])/(extent[2]-extent[1])
        base = lo.lerp(mid,2*t) if t<.5 else mid.lerp(hi,2*t-1)
        return base*(1+.05*noise.noise(p*4))
    obj = m.finish(name,paint=paint)
    crown_uv(obj,m,{"8CC63F"},(extent[1]+extent[2])/2,extent[0]/2,(extent[2]-extent[1])/2)
    if name.endswith("c"):
        for v in obj.data.vertices:
            v.co *= .75
        obj.data.update()
    return obj


def cylinder_angles(points,cx,cy,axis):
    pairs = [(p.x-cx,p.z-cy) if axis=="Y" else (p.x-cx,p.y-cy) for p in points]
    u = [atan2(y,x)/(2*pi)+.5 for x,y in pairs]
    if max(u)-min(u)>.5:
        u = [t+1 if t<.5 else t for t in u]
    return u


def pine(name):
    m = Clay()
    m.lathe((0,0,0),[(0,.15,.15),(.05,.15,.15),(.12,.13,.13),(.52,.115,.115)],
            "87562E",18)
    tiers = [(.95,.75,.40),(.78,.68,.90),(.60,.60,1.35),(.40,.55,1.75)]
    if name.endswith("b"):
        tiers = [(r*.85,h,z) for r,h,z in [(.95,.81,.40),(.80,.77,.93),
                 (.65,.70,1.43),(.51,.65,1.90),(.35,.57,2.33)]]
    green,rim = [Vector(linear_color(c)) for c in ("3F9B4D","5BB456")]
    segments = [(len(m.faces),0,.52,.15,0)]
    for radius,height,z in tiers:
        profile = [(0,radius-.085),(.025,radius-.031),(.067,radius),
                   (.110,radius-.016),(.20*height,radius*.88),(.50*height,radius*.48),
                   (.79*height,radius*.22),(.96*height,radius*.063)]
        rings = [[(b*cos(j*pi/10),b*sin(j*pi/10),z+a) for j in range(20)] for a,b in profile]
        m.domed_rings(rings,(0,0,z+height),"3F9B4D")
        segments.append((len(m.faces),z,height,radius,20))
    def paint(role,p,col):
        if role!="3F9B4D":
            return col
        # Use both radius and elevation so an overlapping tier's rim does
        # not paint a horizontal band onto the tier immediately below it.
        r = sqrt(p.x*p.x+p.y*p.y)
        gain = max(max(0,1-abs(p.z-z-.067)/.14)*max(0,1-abs(r-radius)/.20)
                   for radius,_,z in tiers)
        return green.lerp(rim,gain)
    obj = m.finish(name,paint=paint)
    uv = obj.data.uv_layers.new(name="BakeUV")
    row = 0
    for f in obj.data.polygons:
        while f.index>=segments[row][0]:
            row += 1
        end,z,h,r,fan = segments[row]
        points = [obj.data.vertices[i].co for i in f.vertices]
        y = row/len(segments)
        bottom = end-fan-1 if fan else end-2
        if f.index>=bottom:
            cx = .87 if f.index==bottom else .96
            cap_radius = max(p.xy.length for p in points)
            coords = [(cx+.028*p.x/cap_radius,y+(.50+.21*p.y/cap_radius)/len(segments)) for p in points]
        else:
            us = cylinder_angles(points,0,0,"Z")
            # 绕一圈的 u 跨过接缝的那几块会到 1.05；要留在底盖那块小圆（x 从 .842 起）左边，不然接缝烘成一道黑缝
            coords = [(.025+.74*t,y+.021+(1/len(segments)-.042)*(p.z-z)/h) for t,p in zip(us,points)]
        for i,coord in zip(f.loop_indices,coords):
            uv.uv[i].vector = coord
    return obj


def bush(name="bush"):
    m = Clay()
    balls = [(0,.02,.39,.40),(-.36,-.11,.26,.31),(.34,.03,.27,.33),(.05,-.28,.23,.30)]
    metaballs(m,balls,(1.03,.012,.70),"70B53C",440)
    if name.endswith("flowering"):
        # Anchor each blossom directly to the upper skin at its own X/Y.
        from mathutils.bvhtree import BVHTree
        hull = BVHTree.FromPolygons(m.vertices,m.faces)
        for j in range(6):
            a,r = j*pi/3+.22,(.18,.25)[j%2]
            x,y = r*cos(a),r*sin(a)
            p,_,_,_ = hull.ray_cast(Vector((x,y,2)),Vector((0,0,-1)))
            m.oval((x,y,p.z+.014),(.044,.044,.031),"FF8DB3",8,4)
    obj = m.finish(name)
    if name=="bush":
        crown_uv(obj,m,{"70B53C"},.356,.515,.344)
    return obj


def fence_run(length,sections,name="fence_2m"):
    m = Clay()
    rng = Random(81+sections)
    def wood():
        return tint("C68848",rng.uniform(.95,1.05))
    for j in range(sections+1):
        x = length*(j/sections-.5)
        color = wood()
        # Rounded square cross-section, capped with a shallow dome.
        rings = []
        for z,r in [(0,.066),(.015,.070),(.68,.070),(.711,.068),(.732,.055),(.746,.031)]:
            ring = [(-r+.013,-r),(r-.013,-r),(r,-r+.013),(r,r-.013),
                    (r-.013,r),(-r+.013,r),(-r,r-.013),(-r,-r+.013)]
            rings.append([(x+dx,dy,z) for dx,dy in ring])
        m.domed_rings(rings,(x,0,.75),color)
    for j in range(sections):
        dx = length/sections
        for z in (.32,.60):
            m.soft_box(((j+.5)*dx-length/2,.035,z),(dx-.04,.08,.12),wood(),.012)
    return m.finish(name)


def hay_round():
    m = Clay()
    # Local Y is the cylinder axis. Both exposed end faces share the same 2.5-turn coil.
    profile = [(-.475,.38),(-.466,.426),(-.440,.465),(-.401,.491),(-.355,.5),
               (.355,.5),(.401,.491),(.440,.465),(.466,.426),(.475,.38)]
    body = [[(r*cos(j*pi/16),-d,.5+r*sin(j*pi/16)) for j in range(32)] for d,r in profile]
    m.rings(body,"F2C04A",True,caps=False)
    for y in (-.24,.24):
        m.rings([[(r*cos(j*pi/16),y-d,.5+r*sin(j*pi/16)) for j in range(32)]
                 for d,r in [(-.014,.499),(-.010,.506),(.010,.506),(.014,.499)]],
                "B57A33",True,caps=False)
    streak_start = len(m.faces)
    for j,y in enumerate([-.332,-.292,-.17,-.111,-.043,.019,.077,.157,.201,.307]):
        a0 = -.75+.57*j
        span = 1.7+.6*(j%3)
        verts = []
        for k in range(18):
            a = a0+span*k/17
            half = .0035*sin(pi*k/17)
            for s in (-1,1):
                verts.append((.501*cos(a),y+.005*sin(3*a+j)+s*half,.5+.501*sin(a)))
        m.add(verts,[(2*k,2*k+1,2*k+3,2*k+2) for k in range(17)],"F9D46A",True)
    # The end faces follow an Archimedean groove. The surface dips at the
    # centre of the coil, and both flanks meet the flat straw again.
    def section(u,side):
        a = 2*pi*u
        samples = [(0,0)]
        for turn in range(-1,4):
            t = turn+u
            r = .017+.345*t/2.5
            active = 0<=t<=2.5
            for delta,depth in [(-.010,0),(0,.010),(.010,0)]:
                samples.append((max(0,min(.38,r+delta)),depth if active else 0))
        samples.append((.38,0))
        return [(r*cos(a),side*(.475-d),.5+r*sin(a)) for r,d in samples]
    end_start = len(m.faces)
    for side in (-1,1):
        for j in range(32):
            u = j/32
            left,right = section(u,side),section(u+1/32,side)
            n = len(left)
            verts = left+right
            faces,colors = [],[]
            for k in range(n-1):
                if left[k]==left[k+1] and right[k]==right[k+1]:
                    continue
                face = (k,k+1,n+k+1,n+k)
                faces.append(face if side<0 else face[::-1])
                turn = (k-1)//3-1
                groove = k>=1 and (k-1)%3<2 and 0<=turn+u+.5/32<=2.5
                colors.append("DDA23A" if groove else "F2C04A")
            m.add(verts,faces,colors,True)
    obj = m.finish("hay_round")
    uv = obj.data.uv_layers.new(name="BakeUV")
    for face,(color,_) in zip(obj.data.polygons,m.shading):
        points = [obj.data.vertices[i].co for i in face.vertices]
        if face.index>=end_start:
            cx = .25 if face.center.y<0 else .75
            coords = [(cx+.535*p.x,.226+.535*(p.z-.5)) for p in points]
        elif color=="F9D46A":
            j,k = divmod(face.index-streak_start,17)
            x,y = .02+.196*(j%5),.924+.044*(j//5)
            coords = [(x+.17*k/17,y),(x+.17*k/17,y+.019),
                      (x+.17*(k+1)/17,y+.019),(x+.17*(k+1)/17,y)]
        else:
            us = cylinder_angles(points,0,.5,"Y")
            if color=="B57A33":
                cy = -.24 if face.center.y<0 else .24
                coords = [(.025+.95*t,(.835 if cy<0 else .876)+(p.y-cy)*.65) for t,p in zip(us,points)]
            else:
                coords = [(.025+.95*t,.464+.35*(p.y+.475)/.95) for t,p in zip(us,points)]
        for i,coord in zip(face.loop_indices,coords):
            uv.uv[i].vector = coord
    return obj


def rock(name):
    m = Clay()
    a = name.endswith("a")
    sx,sy,sz = (.27,.21,.30) if a else (.22,.185,.21)
    m.lathe((0,0,0),[(z*sz,r*sx,r*sy) for z,r in
            [(0,.64),(.12,.89),(.35,1),(.62,.97),(.84,.81),(.98,.48),(1,.26)]],"BCC2C5",16)
    top = Vector(linear_color("D3D8DA"))
    return m.finish(name,paint=lambda role,p,c:c.lerp(top,p.z/sz))


def shore_stone(index):
    m = Clay()
    width = [.32,.40,.27,.36,.30,.35,.25][index%7]
    m.oval((0,0,.24*width),(width/2,width*.39,width*.25),
           ("B7BEC2","C9CED1")[index%2],14,7)
    return m.finish("Shore stone")


def lily_pad(radius,flower=False):
    m = Clay()
    points = [(0,0)]+[(radius*cos(radians(20+320*j/30)),radius*sin(radians(20+320*j/30)))
                         for j in range(31)]
    n = len(points)
    verts = [(x,y,z) for z in (.003,.023) for x,y in points]
    faces = [(0,k+1,k) for k in range(1,n-1)]+[(n,n+k,n+k+1) for k in range(1,n-1)]
    faces += [(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)]
    m.add(verts,faces,"66BC3E")
    if flower:
        for j in range(8):
            a = j*pi/4
            m.oval((.066*cos(a),.066*sin(a),.069),(.099,.047,.032),"FFFFFF",10,5,
                   rotation=(0,-.32,a))
        m.oval((0,0,.080),(.045,.045,.033),"FFD23F",12,5)
    pink = Vector(linear_color("FFB3C9"))
    def paint(role,p,col):
        return col.lerp(pink,max(0,min(1,(p.xy.length-.104)/.055))) if role=="FFFFFF" else col
    return m.finish("Lily pad",paint=paint)


def milk_can():
    m = Clay()
    m.lathe((0,0,0),[(0,.142,.142),(.012,.160,.160),(.035,.162,.162),
            (.055,.154,.154),(.29,.154,.154),(.319,.146,.146),
            (.355,.102,.102),(.365,.09,.09),(.403,.09,.09)],"C9D3DA",20)
    for z,r in [(.10,.158),(.26,.158),(.402,.102)]:
        m.lathe((0,0,z),[(-.007,r-.002,r-.002),(-.004,r,r),(.004,r,r),(.007,r-.002,r-.002)],
                "E4EAEE",20)
    m.lathe((0,0,.41),[(-.008,.104,.104),(.001,.105,.105),(.010,.087,.087)],"C9D3DA",20)
    return m.finish("milk_can")


def pond():
    """Standalone pond uses the same outline, stones and pads as the ground painting."""
    poly,stones = shore(19)
    center = Vector((-.12,-22.26))
    rim = [point-center for point in poly[::6]]
    m = Clay()
    rings = [[(*((point.normalized()*max(.02,point.length-inset))),z) for point in rim]
             for inset,z in [(0,.012),(.060,.014),(.068,.014),(.60,.014)]]
    n = len(rim)
    verts = [p for ring in rings for p in ring]
    for i,color in enumerate(("C4F0F8","5FC9E9","5FC9E9")):
        m.add(verts,[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j)
                     for j in range(n)],color)
    m.add(rings[-1],[tuple(range(n))],"42B2DC")
    obj = m.finish("pond")
    parts = [obj]
    for i,xy in enumerate(stones):
        pebble = shore_stone(i)
        pebble.location = (*tuple(xy-center),0)
        pebble.rotation_euler.z = i*2.399963
        parts.append(pebble)
    for i,(x,y,r) in enumerate(pads(19)):
        pad = lily_pad(r,flower=i==1)
        pad.location = (x-center.x,y-center.y,.014)
        pad.rotation_euler.z = (.72,-.40,2.02)[i]
        parts.append(pad)
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.join()
    return obj
