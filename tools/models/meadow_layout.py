"""Authored placement in Blender cells. Border groups follow the paddock size."""
from math import atan2, degrees, hypot, sqrt
from random import Random


def layout_for(w, h):
    # North and south use absolute offsets from their respective grid edges.
    # Left and right use the same authored distances from the sides.
    north = [
        ("pine_a",6.60,4.90,1.05),("pine_b",7.70,5.90,.90),
        ("tree_round_a",-2,3.9,1.20),("tree_round_b",-.4,6.4,1),
        ("tree_round_c",8.90,5.20,.95),("bush",.90,3.55,.9),
        ("bush",9.20,2.30,.8),("bush_flowering",14.60,.20,.9),
        ("rock_a",3,1.90,.8),("rock_b",3.35,2.05,.55),
    ]
    sides = [
        ("pine_a",-2.45,.50,.95),("tree_round_a",-2.75,-2.60,1.10),
        ("bush",-2.2,-10.2,1),("tree_round_b",-2.7,-12.8,1.15),
        ("pine_a",w+2.50,-2.20,.95),("tree_round_a",w+2.90,-10,1.20),
        ("bush",w+2.20,-13.20,1),
    ]
    south = [
        ("tree_round_c",4.20,-3.40,.9),("bush",6.6,-2.60,.7),
        ("pine_a",8.6,-3.30,.85),("pine_b",9.4,-3.60,.75),
        ("tree_round_a",-1.6,-7.60,1),("tree_round_a",14.4,-7.80,1.1),
        ("bush",6,-8.40,.9),
    ]
    rng = Random(328)
    objects = [(name,x,y,0,s,rng.uniform(0,360)) for name,x,y,s in
               [(n,x*w/12,y,s) for n,x,y,s in north]+sides+
               [(n,x*w/12,y-h,s) for n,x,y,s in south]]
    for x,y,z in [(3.9,3.30,0),(4.90,3.30,0),(4.40,3.30,sqrt(.75)),
                  (11.4,-h-2.55,0),(12.45,-h-2.65,0)]:
        objects.append(("hay_round",x*w/12,y,z,1,0))
    objects += [("milk_can",w-1.20,2.95,0,1,0),("milk_can",w-1.48,3.20,0,1,0)]
    fences = [((-1,2.55),(2.8,2.95),4),((-1.95,-4.6),(-1.95,-8.6),4),
              ((-1.6,-14.6),(-1.6,-18.6),4),((w+1.95,-5),(w+1.95,-8),3),
              ((w+1.75,-15),(w+1.75,-19),4),((1.6,-h-2.2),(3.6,-h-2.2),2)]
    return objects, fences


def fence_transform(a,b):
    return ((a[0]+b[0])/2,(a[1]+b[1])/2,hypot(b[0]-a[0],b[1]-a[1]),
            degrees(atan2(b[1]-a[1],b[0]-a[0])))


def pond_circles(h):
    return [(-.30,-h-3.25,1.15),(.75,-h-3.55,.85),(-1,-h-2.75,.70)]


def pads(h):
    return [(-.6,-h-3.1,.23),(.4,-h-3.7,.26),(.9,-h-3.2,.18)]


def shore(h):
    # The three circles overlap. Intersect a radial ray with the outermost
    # circle, then distribute stones by arc length along that actual outline.
    from math import cos, pi, sin
    from mathutils import Vector
    center = Vector((-.12,-h-3.26))
    poly = []
    for j in range(720):
        d = Vector((cos(j*pi/360),sin(j*pi/360)))
        hits = []
        for x,y,r in pond_circles(h):
            v = Vector((x,y))-center
            disc = v.dot(d)**2-v.length_squared+r*r
            if disc >= 0:
                hits.append(v.dot(d)+sqrt(disc))
        poly.append(center+d*max(hits))
    distances = [0.]
    for i, point in enumerate(poly):
        distances.append(distances[-1]+(poly[(i+1)%len(poly)]-point).length)
    from bisect import bisect_right
    stones = []
    for j in range(14):
        t = (j+.25)*distances[-1]/14
        i = bisect_right(distances,t)-1
        stones.append(poly[i].lerp(poly[(i+1)%len(poly)],(t-distances[i])/(distances[i+1]-distances[i])))
    return poly,stones
