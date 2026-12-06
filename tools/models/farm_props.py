"""Clay models shared by the game asset library and the baked pasture."""
from math import atan2, cos, pi, radians, sin
from random import Random

import bpy
import numpy as np

from mathutils import Vector
from clay import Clay, tint
from foliage import crown_rings, leaf_sprays, lobes, ornaments, pine_rings, pine_tiers
from geometry import linear_color
from meadow_layout import pads, shore
from pasture_details import blade


def crown_mesh(name):
    m = Clay()
    charts = []
    trunk_scale = .75 if name=="tree_round_c" else 1
    if not name.startswith("bush"):
        # One fluted piece from the spreading roots to the fork.
        rings = []
        for z,r,flare in [(0,.29,.16),(.055,.285,.19),(.18,.215,.14),(.48,.167,.05),(.83,.155,.02),(1.47,.14,0)]:
            ring = []
            for j in range(24):
                a = 2*pi*j/24
                rr = r*(1+flare*cos(4*a+.4))
                ring.append(((rr*cos(a)+.036*z)*trunk_scale,rr*sin(a)*trunk_scale,z*trunk_scale))
            rings.append(ring)
        m.rings(rings,"9F6635",True)
        for angle,z in ((.49,.58),(3.78,.73)):
            points = [(d*cos(angle)*trunk_scale,d*sin(angle)*trunk_scale,h*trunk_scale)
                      for d,h in [(0,z),(.25,z+.08),(.48,z+.22),(.62,z+.78)]]
            m.tube(points,[r*trunk_scale for r in (.13,.116,.097,.062)],"AD733D",9)
    for rings,base,tip,shade in crown_rings(name):
        start = len(m.faces)
        m.rings(rings,shade,True,caps=False)
        n = len(rings[0])
        first = len(m.vertices)-len(rings)*n
        last = len(m.vertices)-n
        bottom,top = len(m.vertices),len(m.vertices)+1
        m.vertices.extend((base,tip))
        for j in range(n):
            k = (j+1)%n
            m.faces.extend(((first+k,first+j,bottom),(last+j,last+k,top)))
            m.shading.extend(((shade,True),(shade,True)))
        charts.append((start,len(m.faces),len(rings),n))
    return m,charts


def tree_charts(obj,charts):
    # Each leaf mass has its own continuous unwrap, including over the lobes and tips.
    # Other pieces are first projected by Blender and packed into the bottom strip.
    from meadow_bake import unwrap
    unwrap(obj,240,240)
    uv = obj.data.uv_layers.active.uv
    for loop in uv:
        loop.vector.y *= .24
    cols = 3
    rows = (len(charts)+cols-1)//cols
    for slot,(start,end,rings,n) in enumerate(charts):
        for face in obj.data.polygons[start:end]:
            i = face.index-start
            if i < (rings-1)*n:
                row,j = divmod(i,n)
                coords = [(j,row+1),(j+1,row+1),(j+1,row+2),(j,row+2)]
            else:
                j,top = divmod(i-(rings-1)*n,2)
                coords = ([(j,rings),(j+1,rings),(j+.5,rings+1)] if top else
                          [(j+1,1),(j,1),(j+.5,0)])
            for index,(u,v) in zip(face.loop_indices,coords):
                uv[index].vector = ((slot%cols+.04+.92*u/n)/cols,
                                    .25+.75*(slot//cols+.04+.92*v/(rings+1))/rows)


def orchard_details(m,name):
    flowering = name in ("tree_round_b","bush_flowering")
    for j,(p,normal,radius) in enumerate(ornaments(name)):
        p,normal = Vector(p),Vector(normal)
        if flowering:
            flower = Clay()
            for petal in range(5):
                angle = petal*2*pi/5+.15
                rings = []
                for scale,z in [(1,.025),(.78,.17)]:
                    ring = []
                    for k in range(8):
                        t = k*pi/4
                        u = radius*(.54+.48*scale*cos(t))
                        v = radius*.37*scale*sin(t)
                        ring.append((u*cos(angle)-v*sin(angle),u*sin(angle)+v*cos(angle),
                                     radius*(z+.10*scale*cos(t))))
                    rings.append(ring)
                flower.domed_rings(rings,(.54*radius*cos(angle),.54*radius*sin(angle),.22*radius),
                                   "FFF5DD")
            flower.oval((0,0,.20*radius),(.255*radius,.255*radius,.21*radius),"F3AE30",8,3)
            transform = normal.to_track_quat("Z","Y").to_matrix().to_4x4()
            transform.translation = p+normal*.05*radius
            m.append(flower,transform)
        else:
            berry = name=="bush_berries"
            center = p+normal*radius*.25
            x,y,z = center
            if berry:
                m.oval(center,(radius,radius,radius*.96),"C93435",10,4)
                calyx = []
                for k in range(10):
                    rr = radius*(.31 if k%2==0 else .14)
                    a = k*pi/5
                    calyx.append((x+rr*cos(a),y+rr*sin(a),z+radius*.96-.30*rr))
                m.add(calyx,[tuple(range(10))],"823937")
            else:
                m.lathe(center,[(v*radius,s*radius,s*radius) for v,s in
                        [(-.87,.40),(-.48,.87),(.25,1),(.70,.83),(.85,.52),(.72,.17)]],
                        "E74B36" if j%2 else "DB3C30",12)
                m.tube([(x,y,z+.72*radius),(x+.021,y,z+1.25*radius)],[.016,.012],"83552D",6)


def prune_buried_faces(obj,name,charts):
    # Overlapping clumps hide much of each sphere. Discard only faces whose
    # every corner is inside the inscribed ellipsoid of another clump.
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    vertices = np.array([v.co[:] for v in obj.data.vertices])
    interior = []
    for c,r,_ in lobes(name):
        local = (vertices-c)/(np.array(r)*.85)
        interior.append((local*local).sum(axis=1)<1)
    hidden = []
    for i,(start,end,_,_) in enumerate(charts):
        neighbors = [mask for j,mask in enumerate(interior) if j!=i]
        for k in range(start,end):
            face = bm.faces[k]
            indices = [v.index for v in face.verts]
            if any(mask[indices].all() for mask in neighbors):
                hidden.append(face)
    bmesh.ops.delete(bm,geom=hidden,context="FACES")
    bm.to_mesh(obj.data)
    bm.free()


def round_tree(name):
    m,charts = crown_mesh(name)
    orchard_details(m,name)
    for verts,color in leaf_sprays(name):
        m.add(verts,[(k,k+3,k+4,k+1) for k in (0,1,3,4,6,7,9,10)],color,True)
    leaf_colors = {shade for _,_,shade in lobes(name)}
    ztop = max(c[2]+r[2] for c,r,_ in lobes(name))
    def paint(role,p,col):
        if role in leaf_colors:
            t = max(0,(p.z/ztop-.23)/.77)
            return Vector((col.x*(.51+.62*t),col.y*(.55+.56*t),col.z*(.48+.54*t)))
        return col
    obj = m.finish(name,paint=paint)
    tree_charts(obj,charts)
    prune_buried_faces(obj,name,charts)
    return obj


def bush(name="bush"):
    return round_tree(name)


def cylinder_angles(points,cx,cy,axis):
    pairs = [(p.x-cx,p.z-cy) if axis=="Y" else (p.x-cx,p.y-cy) for p in points]
    u = [atan2(y,x)/(2*pi)+.5 for x,y in pairs]
    if max(u)-min(u)>.5:
        u = [t+1 if t<.5 else t for t in u]
    return u


def pine(name):
    m = Clay()
    m.lathe((0,0,0),[(0,.193,.185),(.065,.194,.183),(.19,.15,.15),(1.01,.12,.12)],
            "87562E",18)
    tiers = pine_tiers(name)
    green,rim = [Vector(linear_color(c)) for c in ("4F802F","91B941")]
    segments = [(len(m.faces),0,1.01,.194,0)]
    for tier,(radius,height,z) in enumerate(tiers):
        # The skirt curls under, then tapers into a soft convex shoulder.
        rings = pine_rings(tier,radius,height,z)
        if tier+1<len(tiers):
            cover = tiers[tier+1][2]+.12*tiers[tier+1][1]
            rings = rings[:next(j for j,ring in enumerate(rings) if min(v[2] for v in ring)>cover)+1]
            peak = (0,0,max(v[2] for v in rings[-1])+.008)
        else:
            peak = (.07*radius,0,z+height)
        m.domed_rings(rings,peak,"3F9B4D")
        segments.append((len(m.faces),z,height,radius,len(rings[0])))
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
            coords = [(.025+.74*t,y+.021+(1/len(segments)-.042)*(p.z-z+.11*h)/(1.12*h)) for t,p in zip(us,points)]
        for i,coord in zip(f.loop_indices,coords):
            uv.uv[i].vector = coord
    return obj


def fence_run(length,sections,name="fence_2m"):
    m = Clay()
    rng = Random(81+sections)
    def wood():
        return tint("C68848",rng.uniform(.95,1.05))
    posts = []
    for j in range(sections+1):
        x = length*(j/sections-.5)
        dx,dy = rng.uniform(-.025,.025),rng.uniform(-.018,.018)
        h = rng.uniform(.75,.81)
        posts.append((x,dx,dy,h))
        rings = []
        for z,r in [(0,.093),(.05,.096),(h-.115,.084),(h-.09,.094),
                    (h-.058,.099),(h-.026,.091),(h-.007,.066)]:
            ring = []
            for k in range(12):
                a = k*pi/6
                rr = r*(1-.075*cos(4*a))
                ring.append((x+dx*z/h+rr*cos(a),dy*z/h+rr*sin(a),z))
            rings.append(ring)
        color = wood()
        m.rings(rings[:4],color,True)
        m.domed_rings(rings[3:],(x+dx,dy,h),"DEA668")
    for j in range(sections):
        for height,shade in ((.37,"B97F47"),(.72,"C99053")):
            x0,dx0,dy0,h0 = posts[j]
            x1,dx1,dy1,h1 = posts[j+1]
            a = Vector((x0+dx0*height-.034,dy0*height+.046,h0*height))
            b = Vector((x1+dx1*height+.034,dy1*height+.046,h1*height))
            # Rolled ends and a little bow keep the horizontal rails hand-shaped.
            rings = []
            for t,e in [(0,.49),(.030,1),(.52,1),(.970,1),(1,.49)]:
                c = a.lerp(b,t)
                c.z += .012*sin(pi*t)*(1 if j%2 else -1)
                rings.append([tuple(c+Vector((0,.050*e*cos(k*pi/5),.071*e*sin(k*pi/5))))
                              for k in range(10)])
            m.rings(rings,shade,True)
    for x,dx,dy,h in posts:
        for t in (.37,.72):
            m.oval((x+dx*t,dy*t-.082,h*t),(.025,.012,.025),"946136",8,3)
    return m.finish(name)


def hay_round():
    m = Clay()
    # Local Y is the cylinder axis. Both exposed end faces share the same 2.5-turn coil.
    profile = [(-.475,.38),(-.466,.426),(-.440,.465),(-.401,.491),(-.355,.5),
               (.355,.5),(.401,.491),(.440,.465),(.466,.426),(.475,.38)]
    # Parallel straw ridges are pressed in at each binding.
    middle = []
    for i in range(1,12):
        d = -.355+i*.71/12
        r = .482+.016*(i%2)-.016*max(0,1-abs(abs(d)-.24)/.035)
        middle.append((d,r))
    profile[5:5] = middle
    body = [[(r*cos(j*pi/12),-d,.5+r*sin(j*pi/12)) for j in range(24)] for d,r in profile]
    m.rings(body,"F0BF56",True,caps=False)
    for y in (-.24,.24):
        m.rings([[(r*cos(j*pi/12),y-d,.5+r*sin(j*pi/12)) for j in range(24)]
                 for d,r in [(-.027,.477),(-.023,.497),(-.013,.507),(.013,.507),(.023,.497),(.027,.477)]],
                "A96C31",True,caps=False)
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
        for j in range(24):
            u = j/24
            left,right = section(u,side),section(u+1/24,side)
            n = len(left)
            verts = left+right
            faces,colors = [],[]
            for k in range(n-1):
                if left[k]==left[k+1] and right[k]==right[k+1]:
                    continue
                face = (k,k+1,n+k+1,n+k)
                faces.append(face if side<0 else face[::-1])
                turn = (k-1)//3-1
                groove = k>=1 and (k-1)%3<2 and 0<=turn+u+.5/24<=2.5
                colors.append("CB8C34" if groove else "F0BF56")
            m.add(verts,faces,colors,True)
    obj = m.finish("hay_round",paint=lambda role,p,c:
                   c*(1+.055*cos((p.y+.355)*12*pi/.71)) if role=="F0BF56" and abs(p.y)<.355 else c)
    uv = obj.data.uv_layers.new(name="BakeUV")
    for face,(color,_) in zip(obj.data.polygons,m.shading):
        points = [obj.data.vertices[i].co for i in face.vertices]
        if face.index>=end_start:
            cx = .25 if face.center.y<0 else .75
            coords = [(cx+.535*p.x,.226+.535*(p.z-.5)) for p in points]
        else:
            us = cylinder_angles(points,0,.5,"Y")
            if color=="A96C31":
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


def cattails(m,root_x,root_y):
    for i,(dx,dy,h,lean) in enumerate([(-.12,0,.47,-.095),(0,.045,.64,.048),(.12,0,.51,.10)]):
        x,y = root_x+dx,root_y+dy
        m.tube([(x,y,.012),(x+lean*.28,y,h*.55),(x+lean,y+.025,h)],
               [.018,.018,.014],"82983F",7)
        m.oval((x+lean,y+.025,h-.018),(.038,.038,.104),"97613C",9,5,
               rotation=(0,lean,0))
    for j in range(5):
        a = j*2.4+.3
        blade(m,(root_x+.07*cos(a),root_y+.07*sin(a),.01),a,.28+.10*(j%3),.21,.040,
              ("91AC3D","A5B943")[j%2])


def shore_stone(index):
    m = Clay()
    width = [.28,.43,.26,.36,.25,.40,.31][index%7]
    stone = ("B6ABA1","C9BCA7","AFAA9F")[index%3]
    m.oval((0,0,.215*width),(width/2,width*(.37+.05*sin(index)),width*(.27+.045*cos(index))),
           stone,14,6)
    # Slight asymmetry, like a thumb-smoothed pebble, with its underside embedded.
    m.vertices = [(x+.09*z,y*(1+.10*x/width),z) for x,y,z in m.vertices]
    cream = Vector(linear_color("DFCEB6"))
    if index==2:
        # The same bank stone anchors the reeds in the standalone and composed pond.
        cattails(m,.17,-.025)
    return m.finish("Shore stone",paint=lambda role,p,c:
                    c.lerp(cream,.50*max(0,p.z)/width) if role==stone else c)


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
                m.oval((extent*cos(a),extent*sin(a),z),(extent*1.13,spread*1.13,.029),
                       "FFF6EC" if count==6 else "F8BCC3",10,5,rotation=(0,-raise_tip,a))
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
        pad = lily_pad(r,flower=i in (0,1))
        pad.location = (x-center.x,y-center.y,.014)
        pad.rotation_euler.z = (.72,-.40,2.02)[i]
        parts.append(pad)
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.join()
    return obj
