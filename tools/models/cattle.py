"""Clay cattle facing +Y. Each animated part uses the same lit coat atlas."""
from math import copysign, cos, exp, pi, sin
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
import OpenImageIO as oiio
from mathutils import Vector

from geometry import Mesh, PALETTE, empty


# Two cylindrical charts and a row of solid paint chips, with room for mipmaps.
CHARTS = {"body": (.015625, .453125), "head": (.484375, .734375), "muzzle": (.765625, .890625)}
CHIPS = ("cow_white", "cow_black", "cow_coal", "cow_brown", "muzzle_pink",
         "ear_inner", "eye", "nostril", "hoof", "horn")
# angle around the surface, latitude, half-width, half-height, tilt, scallop phase
PIEBALD = [(.41,-.73,.80,.39,.28,.6), (-.87,.19,.70,.38,-.38,1.6),
           (1.77,.51,.60,.36,.28,2.7), (-2.14,-.63,.53,.30,-.22,1.2)]
BROWN = [(-.80,-.48,.78,.40,-.64,.4), (1.06,.56,.80,.42,.49,1.5)]
MARKS = {"cow_white": {"body": PIEBALD, "head": [(-1.29,.90,.67,.37,-.16,.8)]},
         "cow_brown": {"body": BROWN, "head": [(-.11,.57,.36,.76,.08,1.3)]},
         "cow_coal": {}}


def rgb(role):
    return np.array(list(bytes.fromhex(PALETTE[role])), dtype=float)


def coat_material(name, base):
    label = name + "_clay"
    if existing := bpy.data.materials.get(label):
        return existing
    size = 512
    v, u = (np.indices((size, size), dtype=float) + .5) / size
    v = 1-v  # PNG scanlines start at the top.
    angle = (u-.5)*2*pi
    pixels = np.empty((size,size,3), dtype=np.uint8)
    pixels[:] = rgb(base)
    for part,marks in MARKS[base].items():
        low,high = CHARTS[part]
        latitude = ((v-low)/(high-low)-.5)*pi
        for a,t,w,h,slant,phase in marks:
            dy = (latitude-t)/h
            dx = ((angle-a+pi)%(2*pi)-pi)/w-slant*dy
            theta = np.arctan2(dy,dx)
            edge = 1+.13*np.cos(3*theta+phase)+.075*np.sin(2*theta-.8)+.05*np.sin(5*theta+phase)
            cover = np.clip((edge-np.hypot(dx,dy))*32+.5,0,1)[...,None]
            paint = rgb("cow_black" if base=="cow_white" else "cow_white")
            pixels[:] = np.rint(pixels*(1-cover)+paint*cover)
    # Subtle warm value change down the flanks, independent of light direction.
    lo,hi = CHARTS["body"]
    t = np.clip((v-lo)/(hi-lo),0,1)*pi-pi/2
    roll = np.cos(angle)*np.cos(t)
    band = (v>=lo-.01) & (v<=hi+.01)
    gain = 1 + (.064 if base=="cow_coal" else .026)*roll
    pixels[band] = np.clip(pixels[band]*gain[band,None],0,255).astype(np.uint8)
    # Paint inside the sculpted nostrils. The warm lip catches a little colour
    # along the bottom edge; nothing projects above the pink muzzle surface.
    lo,hi = CHARTS["muzzle"]
    latitude = ((v-lo)/(hi-lo)-.5)*pi
    nose = (v>=lo-.012)&(v<=hi+.008)
    pink = rgb("muzzle_pink")
    blush = np.clip(.50-.35*np.sin(latitude),0,1)[...,None]
    color = pink*(1-blush*.07)+np.array([4,-4,-3])*blush
    for side in (-1,1):
        distance = np.hypot((angle-side*.48)/.125,(latitude-.67)/.146)
        inset = np.clip((1-distance)*4+.5,0,1)[...,None]
        lip = np.exp(-((distance-1.17)/.40)**2)[...,None]
        color = color*(1-inset)+rgb("nostril")*inset+lip*np.array([3,3,1])
    pixels[nose] = np.clip(color[nose],0,255).astype(np.uint8)
    for j,role in enumerate(CHIPS):
        pixels[(v>.90) & (u>=j/len(CHIPS)) & (u<(j+1)/len(CHIPS))] = rgb(role)
    with TemporaryDirectory(prefix="animalout_coat_") as tmp:
        path = str(Path(tmp)/(label+".png"))
        out = oiio.ImageOutput.create(path)
        out.open(path,oiio.ImageSpec(size,size,3,oiio.UINT8))
        out.write_image(pixels)
        out.close()
        image = bpy.data.images.load(path)
        image.pack()
    mat = bpy.data.materials.new(label)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = .86
    bsdf.inputs["Specular IOR Level"].default_value = .24
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    mat.node_tree.links.new(tex.outputs["Color"],bsdf.inputs["Base Color"])
    return mat


def soft_power(x, exponent):
    return copysign(abs(x)**exponent,x)


class CowPart(Mesh):
    def __init__(self):
        super().__init__()
        self.coat_uv = {}

    def skin(self, part, center, radii, base, sides, levels):
        rx,ry,rz = radii
        verts, faces, coords = [], [], []
        lo,hi = CHARTS[part]

        def point(angle,t):
            along = sin(t)
            if part == "body":
                # Slightly fuller hips, a tucked chest and a rounded back.
                width = cos(t)**.73
                p = (rx*width*sin(angle)*(1-.043*along), ry*soft_power(along,.90),
                     rz*width*soft_power(cos(angle),.94)-.026*along)
            elif part=="head":
                width = cos(t)**.92
                p = (-rx*width*sin(angle)*(1+.05*along), ry*width*cos(angle)-.035*along, rz*along)
            else:
                # The chart and the surface share the same nostril coordinates.
                hollow = exp(-((abs(angle)-.48)/.16)**2-((t-.67)/.19)**2)
                width = cos(t)
                x = -rx*width*sin(angle)
                y = (ry-.012*hollow)*width*cos(angle)
                z = (rz-.013*hollow)*along
                p = (x,y*cos(.17)-z*sin(.17),y*sin(.17)+z*cos(.17))
            return Vector(center)+Vector(p)

        verts.append(point(0,-pi/2))
        for j in range(1,levels):
            for i in range(sides):
                verts.append(point(2*pi*i/sides-pi,pi*j/levels-pi/2))
        top = len(verts)
        verts.append(point(0,pi/2))
        def strip(j):
            return lo+(hi-lo)*j/levels

        for i in range(sides):
            k = (i+1)%sides
            u,un = i/sides,(i+1)/sides
            faces.append((0,1+k,1+i))
            coords.append((((u+un)/2,lo),(un,strip(1)),(u,strip(1))))
            for j in range(1,levels-1):
                n = 1+(j-1)*sides
                faces.append((n+i,n+k,n+sides+k,n+sides+i))
                coords.append(((u,strip(j)),(un,strip(j)),(un,strip(j+1)),(u,strip(j+1))))
            faces.append((top,top-sides+i,top-sides+k))
            coords.append((((u+un)/2,hi),(u,strip(levels-1)),(un,strip(levels-1))))
        self.coat_uv.update((len(self.faces)+i,c) for i,c in enumerate(coords))
        self.add(verts,faces,base,True)

    def finish_coat(self,name,origin,parent,coat):
        obj = self.finish(name,origin,parent)
        uv = obj.data.uv_layers.new(name="Coat")
        for poly,(role,_) in zip(obj.data.polygons,self.shading):
            if poly.index in self.coat_uv:
                coords = self.coat_uv[poly.index]
            else:
                chip = ((CHIPS.index(role)+.5)/len(CHIPS),.953125)
                coords = [chip]*len(poly.loop_indices)
            for i,coord in zip(poly.loop_indices,coords):
                uv.uv[i].vector = coord
        obj.data.materials.clear()
        obj.data.materials.append(coat)
        return obj


def ear(head, sign, base):
    # A cupped leaf swept along the cheek. The pink bowl shares its rim vertices.
    center = Vector((sign*.410,.48,.794))
    axis = Vector((sign*.121,-.108,.029))
    across = Vector((sign*.068,.071,.012))
    rings = []
    for scale,rise in [(.36,-.052),(.82,-.040),(1,0),(.92,.035),(.64,.040),(.32,.021)]:
        ring = []
        for j in range(16):
            a = sign*2*pi*j/16
            ring.append(center+scale*(axis*cos(a)+across*sin(a)*(1-.26*cos(a)))+Vector((0,0,rise)))
        rings.append(ring)
    head.rings(rings,[base]*64+["ear_inner"]*16+[base,"ear_inner"],True)


def eye(head, sign, dark, calf):
    # Place the iris and glint together on the forward/upward facing surface.
    normal = Vector((sign*.46,.60,.66)).normalized()
    right = Vector((-normal.y,normal.x,0)).normalized()
    up = normal.cross(right)
    center = Vector((sign*.224,.678,.894))
    width,height = (.050,.061) if calf else (.044,.055)
    rings = []
    for scale,depth in [(1.12,-.013),(1.08,-.002),(.79,.006),(.49,.015)]:
        rings.append([center+right*(scale*width*cos(j*pi/6))+up*(scale*height*sin(j*pi/6))
                      +normal*depth for j in range(12)])
    rim = "cow_white" if dark else "eye"
    head.rings(rings,[rim]*24+["eye"]*12+[rim,"eye"],True)
    glint = center+normal*.015-right*.010+up*.012
    head.oval(glint,(.015,.015,.015),"cow_white",8,4)


def make_cow(name):
    calf = name=="calf"
    base = {"cow_black":"cow_coal","cow_brown":"cow_brown"}.get(name,"cow_white")
    coat = coat_material(name,base)
    body,head,tail = CowPart(),CowPart(),CowPart()
    body.skin("body",(0,-.192,.495),(.528,.645,.390),base,20 if calf else 26,10 if calf else 14)
    head.skin("head",(0,.482,.696),(.442,.350,.314),base,20 if calf else 24,10 if calf else 12)
    for s in (-1,1):
        for y in (-.545,.11):
            x = s*.309
            body.lathe((x,y,0),[(0,.080,.089),(.023,.100,.104),(.084,.106,.105)],"hoof",8,False)
            body.lathe((x,y,0),[(.078,.103,.102),(.118,.113,.115),(.32,.108,.112)],base,9)
        ear(head,s,base)
        if calf:
            head.oval((s*.211,.437,.967),(.048,.045,.043),"horn",8,4)
        else:
            head.tube([(s*.203,.436,.921),(s*.219,.424,.970),(s*.245,.408,1.031),
                       (s*.259,.406,1.062),(s*.262,.412,1.073)],
                      [.061,.068,.055,.031,.012],"horn",12)
        eye(head,s,base=="cow_coal",calf)

    # The bridge sits high enough to show the pink muzzle even when facing away.
    head.skin("muzzle",(0,.787,.759),(.318,.209,.168),"muzzle_pink",
              18 if calf else 24,8 if calf else 10)
    tail.tube([(-.09,-.75,.58),(-.142,-.816,.612),(-.202,-.858,.564),
               (-.218,-.874,.486),(-.241,-.881,.442)],[.045,.041,.031,.024,.024],base,8)
    tail.oval((-.251,-.882,.411),(.056,.045,.073),"cow_black" if base=="cow_white" else "hoof",
              10,5,rotation=(-.13,.46,.02))

    def fitted(p,part):
        x,y,z = p
        if calf:
            if part=="head":
                return (x*.9805,.172+(y-.53)*.665,z*.738)
            return (x*.72,-.118+(y+.235)*.455,z*.70)
        return x,y,z

    root = empty("cow")
    for part,mesh,pivot in (("body",body,(0,0,0)),("head",head,(0,.33,.55)),("tail",tail,(-.09,-.75,.58))):
        mesh.vertices = [fitted(v,part) for v in mesh.vertices]
        pivot = (0,0,0) if part=="body" else fitted(pivot,part)
        mesh.finish_coat(part,pivot,root,coat)
    return root
