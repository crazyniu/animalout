"""Round-edged meshes carrying their matte paint in glTF vertex colours."""
from math import cos, pi, sin

import bpy
from mathutils import Euler, Vector
from geometry import Mesh, linear_color


class Clay(Mesh):
    def domed_rings(self,rings,peak,color):
        start = len(self.vertices)
        self.rings(rings,color,True,caps=False)
        n = len(rings[0])
        self.faces.append(tuple(start+i for i in reversed(range(n))))
        self.shading.append((color,False))
        base = len(self.vertices)-n
        tip = len(self.vertices)
        self.vertices.append(peak)
        for i in range(n):
            self.faces.append((base+i,base+(i+1)%n,tip))
            self.shading.append((color,True))

    def finish(self,name,pivot=(0,0,0),parent=None,paint=None):
        data = bpy.data.meshes.new(name)
        data.from_pydata([Vector(v)-Vector(pivot) for v in self.vertices],[],self.faces)
        data.update()
        colors = data.color_attributes.new(name="Clay paint",type="BYTE_COLOR",domain="CORNER")
        palette = {k:Vector(linear_color(k)) for k,_ in self.shading}
        rgba = []
        for f,(role,smooth) in zip(data.polygons,self.shading):
            f.use_smooth = smooth
            for i in f.vertices:
                col = palette[role]
                if paint:
                    col = paint(role,Vector(self.vertices[i]),col)
                rgba.extend((*col,1))
        colors.data.foreach_set("color",rgba)
        data.color_attributes.active_color = colors
        mat = bpy.data.materials.get("Matte clay")
        if not mat:
            mat = bpy.data.materials.new("Matte clay")
            mat.use_nodes = True
            tree = mat.node_tree
            vc = tree.nodes.new("ShaderNodeVertexColor")
            vc.layer_name = colors.name
            bsdf = tree.nodes["Principled BSDF"]
            bsdf.inputs["Roughness"].default_value = 1
            bsdf.inputs["Specular IOR Level"].default_value = 0
            bsdf.inputs["Metallic"].default_value = 0
            tree.links.new(vc.outputs["Color"],bsdf.inputs["Base Color"])
        data.materials.append(mat)
        obj = bpy.data.objects.new(name,data)
        bpy.context.collection.objects.link(obj)
        obj.location = pivot
        obj.parent = parent
        return obj

    def append(self,other,transform):
        start = len(self.vertices)
        self.vertices.extend(transform@Vector(v) for v in other.vertices)
        self.faces.extend(tuple(start+i for i in face) for face in other.faces)
        self.shading.extend(other.shading)

    def box(self,center,size,color,bevel=0,rotation=(0,0,0)):
        if bevel or color not in ("7E4A2B","FFF1D8"):
            return super().box(center,size,color,bevel,rotation)
        # A clipped cuboid has just 44 triangles, including the eight
        # rounded corner triangles. Keep the large plaster/beam faces flat.
        from itertools import product
        half = Vector(size)/2
        r = min(.014,min(half)*.4)
        basis = Euler(rotation).to_matrix()
        pts,positions,faces = [],{},[]
        for sign in product((-1,1),repeat=3):
            for axis in range(3):
                pos = Vector([sign[i]*(half[i]-(0 if i==axis else r)) for i in range(3)])
                positions[sign,axis] = len(pts)
                pts.append(pos)
        def face(indices,normal,smooth):
            a,b,c = [pts[i] for i in indices[:3]]
            if (b-a).cross(c-a).dot(normal)<0:
                indices = indices[::-1]
            faces.append((indices,smooth))
        for axis in range(3):
            other = [j for j in range(3) if j!=axis]
            for s in (-1,1):
                corners = []
                for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]:
                    sign = [0,0,0]
                    sign[axis],sign[other[0]],sign[other[1]] = s,u,v
                    corners.append(positions[tuple(sign),axis])
                normal = Vector((0,0,0))
                normal[axis] = s
                face(corners,normal,False)
            for u,v in product((-1,1),repeat=2):
                ends = []
                for t in (-1,1):
                    sign = [0,0,0]
                    sign[axis],sign[other[0]],sign[other[1]] = t,u,v
                    ends.append([positions[tuple(sign),j] for j in other])
                normal = Vector((0,0,0))
                normal[other[0]],normal[other[1]] = u,v
                face(ends[0]+ends[1][::-1],normal,True)
        for sign in product((-1,1),repeat=3):
            face([positions[sign,axis] for axis in range(3)],Vector(sign),True)
        base = len(self.vertices)
        self.vertices.extend(Vector(center)+basis@v for v in pts)
        for indices,smooth in faces:
            self.faces.append(tuple(base+i for i in indices))
            self.shading.append((color,smooth))

    def soft_box(self,center,size,color,r=.015,rotation=(0,0,0)):
        # Flat lands retain their face normals. The perimeter rolls between them.
        self.box(center,size,color,r,rotation)
        n = len(self.shading)
        for j in range(n-26,n-2):
            if j < n-18 or j >= n-10 or (j-(n-26))%2:
                self.shading[j] = (color,True)


def tint(color,factor):
    return ''.join(f'{min(255,round(int(color[i:i+2],16)*factor)):02X}' for i in (0,2,4))


def metaballs(mesh,balls,extent,color,target):
    field = bpy.data.metaballs.new("Clay union")
    field.resolution = field.render_resolution = .055
    obj = bpy.data.objects.new("Clay union",field)
    bpy.context.collection.objects.link(obj)
    for x,y,z,r in balls:
        e = field.elements.new()
        e.co = (x,y,z)
        e.radius = r*1.27
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    obj.data.calc_loop_triangles()
    mod = obj.modifiers.new("Silhouette budget","DECIMATE")
    mod.ratio = min(1,(target-3)/len(obj.data.loop_triangles))
    bpy.ops.object.modifier_apply(modifier=mod.name)
    verts = [v.co.copy() for v in obj.data.vertices]
    lo = Vector([min(p[i] for p in verts) for i in range(3)])
    hi = Vector([max(p[i] for p in verts) for i in range(3)])
    width,bottom,top = extent
    scale = width/max(hi.x-lo.x,hi.y-lo.y)
    points = [((p.x-(lo.x+hi.x)/2)*scale,(p.y-(lo.y+hi.y)/2)*scale,
               bottom+(p.z-lo.z)*(top-bottom)/(hi.z-lo.z)) for p in verts]
    mesh.add(points,[tuple(p.vertices) for p in obj.data.polygons],color,True)
    bpy.data.objects.remove(obj,do_unlink=True)


def crown_uv(obj,mesh,leaf_colors,zc,radius,halfheight):
    """Two continuous stereographic crown charts. Their gutters survive JPEG filtering."""
    from math import atan2
    uv = obj.data.uv_layers.new(name="BakeUV")
    for poly,(color,_) in zip(obj.data.polygons,mesh.shading):
        top = poly.center.z >= zc
        leaf = color in leaf_colors
        coords = []
        for i in poly.vertices:
            p = obj.data.vertices[i].co
            if leaf:
                d = Vector((p.x/radius,p.y/radius,(p.z-zc)/halfheight)).normalized()
                den = 1+(d.z if top else -d.z)
                u = (.25 if top else .75)+.198*d.x/den
                v = .58+.345*d.y/den
                coords.append([u,v])
            else:
                coords.append([atan2(p.y,p.x)/(2*pi)+.5,p.z])
        if not leaf:
            if max(c[0] for c in coords)-min(c[0] for c in coords)>.5:
                coords = [[u+1 if u<.5 else u,z] for u,z in coords]
            if abs(poly.normal.z)>.99:
                cx = .78 if poly.normal.z<0 else .94
                coords = [[cx+obj.data.vertices[i].co.x*.18,.09+obj.data.vertices[i].co.y*.18]
                          for i in poly.vertices]
            else:
                coords = [[.03+.65*u,.035+.125*z] for u,z in coords]
        for loop,p in zip(poly.loop_indices,coords):
            uv.uv[loop].vector = p
