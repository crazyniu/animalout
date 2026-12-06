"""Clay models shared by the game asset library and the baked pasture."""
from math import asin, atan2, cos, pi, radians, sin, sqrt
from random import Random

import bpy

from mathutils import Vector
from clay import Clay, tint
from foliage import lobes, pine_rings, pine_tiers
from geometry import linear_color
from meadow_layout import pads, shore
from props import blossom


def foliage_mesh(name):
    bush = name.startswith("bush")
    m = Clay()
    if not bush:
        k = .75 if name.endswith("c") else 1
        m.lathe((0,0,0),[(z*k,rx*k,ry*k) for z,rx,ry in
                [(0,.23,.22),(.08,.25,.23),(.17,.20,.20),(.67,.16,.17),(1.33,.14,.14)]],"A16B39",16)
    charts = []
    for center,radii,shade in lobes(name):
        start = len(m.faces)
        m.oval(center,radii,shade,12 if bush else 16,6 if bush else 8)
        charts.append((start,len(m.faces),center,radii))
    return m,charts


def foliage_object(m,name,charts):
    ztop = max(c[2]+r[2] for c,r,_ in lobes(name))
    leaf_colors = {color for _,_,color in lobes(name)}
    def paint(role,p,col):
        if role not in leaf_colors:
            return col
        t = p.z/ztop
        return Vector((col.x*(.78+.34*t),col.y*(.82+.26*t),col.z*(.72+.23*t)))
    obj = m.finish(name,paint=paint)
    # Intersecting round lobes each get their own chart. Projection from the
    # common crown centre would paint one lobe's crease onto its neighbour.
    if name=="bush_flowering":
        return obj
    uv = obj.data.uv_layers.new(name="BakeUV")
    groups = [(start,end,center,radii,False) for start,end,center,radii in charts]
    if charts[0][0]:
        groups.append((0,charts[0][0],(0,0,0),(1,1,ztop),True))
    rows = (len(groups)+1)//2
    for slot,(start,end,center,radii,trunk) in enumerate(groups):
        for i in range(start,end):
            face = obj.data.polygons[i]
            pts = [obj.data.vertices[j].co for j in face.vertices]
            rel = [Vector(tuple((p[k]-center[k])/radii[k] for k in range(3))) for p in pts]
            if not trunk:
                longitude = [atan2(q.y,q.x)/(2*pi)+.5 if abs(q.z)<.999 else None for q in rel]
                sides = [u for u in longitude if u is not None]
                crosses_seam = max(sides)-min(sides)>.5
                wrapped = [u+1 if crosses_seam and u<.5 else u for u in sides]
                middle = sum(wrapped)/len(wrapped)
                us = [middle if u is None else u+1 if crosses_seam and u<.5 else u for u in longitude]
                vs = [.5+asin(max(-1,min(1,q.z)))/pi for q in rel]
            elif abs(face.normal.z)>.99:
                us = [.30+.6*q.x for q in rel]
                vs = [.76+.6*q.y for q in rel]
            else:
                us = cylinder_angles(rel,0,0,"Z")
                vs = [.04+.80*q.z for q in rel]
            for loop,u,v in zip(face.loop_indices,us,vs):
                uv.uv[loop].vector = ((slot%2+.033+.87*u)/2,(slot//2+.04+.92*v)/rows)
    return obj


def round_tree(name):
    m,charts = foliage_mesh(name)
    return foliage_object(m,name,charts)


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
    tiers = pine_tiers(name)
    green,rim = [Vector(linear_color(c)) for c in ("448443","81B14F")]
    segments = [(len(m.faces),0,.52,.15,0)]
    for tier,(radius,height,z) in enumerate(tiers):
        # The skirt curls under, then tapers into a soft convex shoulder.
        rings = pine_rings(tier,radius,height,z)
        m.domed_rings(rings,(.07*radius,0,z+height),"3F9B4D")
        segments.append((len(m.faces),z,height,radius,22))
    def paint(role,p,col):
        if role!="3F9B4D":
            return col
        r = p.xy.length
        lip = max(max(0,1-abs(p.z-z-.11*h)/(.27*h))*max(0,1-abs(r-radius)/.25)
                  for radius,h,z in tiers)
        top = p.z/(tiers[-1][1]+tiers[-1][2])
        return green.lerp(rim,.14+.37*top+.27*lip)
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
    m,charts = foliage_mesh(name)
    if name.endswith("flowering"):
        # Anchor each blossom directly to the upper skin at its own X/Y.
        from mathutils.bvhtree import BVHTree
        hull = BVHTree.FromPolygons(m.vertices,m.faces)
        for j in range(5):
            a,r = j*2*pi/5+.29,(.23,.29)[j%2]
            x,y = r*cos(a),r*sin(a)
            p,_,_,_ = hull.ray_cast(Vector((x,y,2)),Vector((0,0,-1)))
            blossom(m,(x,y,p.z+.018),.084,("FFF6DD","FFB6B8","FFF9EC")[j%3],"EEB343",7,tilt=.16)
    return foliage_object(m,name,charts)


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
        for z in (.32,.60):
            # Dark rounded peg ends on the viewer-facing side of the rail.
            m.oval((x,-.069,z),(.022,.008,.022),"86663F",8,3)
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
    m.rings(body,"F0BF56",True,caps=False)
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
            for delta,depth in [(-.017,0),(0,.019),(.017,0)]:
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
                colors.append("CB8C34" if groove else "F0BF56")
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
            [(0,.64),(.12,.89),(.35,1),(.62,.97),(.84,.81),(.98,.48),(1,.26)]],"B3AEA5",16)
    m.vertices = [(x+.105*z,y*(1+.15*x/sx),z*(1-.09*x/sx)) for x,y,z in m.vertices]
    top = Vector(linear_color("DDD3C2"))
    return m.finish(name,paint=lambda role,p,c:c.lerp(top,p.z/sz))


def shore_stone(index):
    m = Clay()
    width = [.32,.40,.27,.36,.30,.35,.25][index%7]
    m.oval((0,0,.215*width),(width/2,width*.39,width*.27),
           ("B6ABA1","C9BCA7","AFAA9F")[index%3],16,8)
    # Slight asymmetry, like a thumb-smoothed pebble, with its underside embedded.
    m.vertices = [(x+.09*z,y*(1+.10*x/width),z) for x,y,z in m.vertices]
    cream = Vector(linear_color("DFCEB6"))
    return m.finish("Shore stone",paint=lambda role,p,c: c.lerp(cream,.50*max(0,p.z)/width))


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
        for count,extent,spread,raise_tip,z,phase in [(8,.082,.042,.25,.065,0),(6,.058,.035,.66,.087,.29)]:
            for j in range(count):
                a = j*2*pi/count+phase
                m.oval((extent*.86*cos(a),extent*.86*sin(a),z),(extent,spread,.024),
                       "FFF6EC",10,5,rotation=(0,-raise_tip,a))
        m.oval((0,0,.115),(.035,.035,.026),"EDB447",10,5)
    yellowgreen = Vector(linear_color("A8CC5A"))
    pink = Vector(linear_color("F4D2CE"))
    def paint(role,p,col):
        if role=="66BC3E":
            return col.lerp(yellowgreen,.32+.30*p.y/radius)
        if role=="FFF6EC":
            return col.lerp(pink,.48*max(0,1-p.xy.length/.14))
        return col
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
    for side in (-1,1):
        m.tube([(side*.125,0,.322),(side*.182,0,.339),(side*.185,0,.382),
                (side*.109,0,.385)],[.011,.014,.014,.011],"99ADB0",8)
    m.oval((0,0,.423),(.040,.035,.018),"DDE7E3",10,4)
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
