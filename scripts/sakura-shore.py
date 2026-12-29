"""Blender --background --factory-startup --python sakura-shore.py -- OUTPUT_DIR"""
import bpy, bmesh, math, random, sys, pathlib
from math import cos,sin,pi
from mathutils import Vector
out=pathlib.Path(sys.argv[-1]).resolve()
out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(83)
palette={'Vermilion':'963925','Cypress':'432f28','Tiles':'303944','Gilt':'c5863c',
         'Shoji':'eed8ac','Stone':'465056','Pine':'203e35','Plaster':'d5b995','Moss':'4f633c'}
parts={}
def form(k,vs,fs):
    v,f=parts.setdefault(k,([],[]))
    n=len(v)
    v.extend((x,-z,y) for x,y,z in vs)
    f.extend(tuple(i+n for i in face) for face in fs)
def box(k,x,y,z,w,h,d):
    form(k,[(x+a*w*.5,y+b*h*.5,z+c*d*.5) for b in [-1,1] for a,c in [(-1,-1),(1,-1),(1,1),(-1,1)]],
         [(0,1,2,3),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)])
def beam(k,a,b,r,s=None,n=8):
    if s is None:s=r
    axis=Vector(b)-Vector(a)
    u=axis.orthogonal().normalized()
    v=axis.cross(u).normalized()
    vs=[Vector(c)+rad*(cos(i*2*pi/n)*u+sin(i*2*pi/n)*v) for c,rad in [(a,r),(b,s)] for i in range(n)]
    form(k,vs,[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)])
def roof(x,y,z,w,h):
    for edge in range(4):
        dx,dz=round(cos(edge*pi/2)),round(sin(edge*pi/2))
        def at(u,r,b=0):
            return (x+(dx-dz*u)*w*r,y+h*((1-r)**1.65+.21*u**4*r**3)+b,z+(dz+dx*u)*w*r)
        vs=[at(i/8-1,.06+j*.94/5,b) for b in [0,-.075] for j in range(6) for i in range(17)]
        fs=[]
        for j in range(5):
            for i in range(16):
                a=j*17+i
                for b in [a,a+102]: fs.append((b,b+1,b+18,b+17))
        for i in range(16):fs.append((85+i,86+i,188+i,187+i))
        form('Tiles',vs,fs)
        for i in range(16):beam('Cypress',at(i/8-1,1,-.1),at((i+1)/8-1,1,-.1),.044)
        for j in range(5):beam('Tiles',at(1,j/5,.035),at(1,(j+1)/5,.035),.07)
        for i in range(-6,7,2):
            beam('Vermilion',at(i/8,.55,-.42),at(i/8,.91,-.12),.052)
def hall(x,y,z,w,h,tiers):
    box('Stone',x,y-.09,z,1.9*w,.28,1.9*w)
    for layer in range(tiers):
        a=w*(1-.075*layer)
        box('Plaster',x,y+h*.46,z,a*1.14,h*.94,a*1.14)
        for side in [-1,1]:
            for i in range(-2,3):
                u=i*a*.22
                box('Shoji',x+u,y+h*.52,z+side*.58*a,a*.17,h*.54,.046)
                box('Shoji',x+side*.58*a,y+h*.52,z+u,.046,h*.54,a*.17)
                box('Vermilion',x+u-a*.11,y+h*.53,z+side*.63*a,.069,h,.077)
                box('Cypress',x+u,y+.22,z+side*.78*a,.046,.41,.045)
            for dy in [.16,.39]:
                box('Vermilion',x,y+dy,z+side*.78*a,a*1.57,.045,.054)
                box('Vermilion',x+side*.78*a,y+dy,z,.054,.045,a*1.57)
        box('Cypress',x,y,z,1.67*a,.13,1.67*a)
        box('Vermilion',x,y+h-.14,z,1.41*a,.16,1.41*a)
        roof(x,y+h,z,a,a*.49)
        y+=h+a*.225
    beam('Gilt',(x,y,z),(x,y+w*.95,z),.076,.012)
    if tiers>1:
        for j in range(8):beam('Gilt',(x,y+.5+j*.14,z),(x,y+.55+j*.14,z),.21-.017*j)
def bank(x,z,w,d):
    for j in range(48):
        a=random.random()*2*pi
        r=random.uniform(.55,1.65)
        px=x+w*cos(a)
        pz=z+d*sin(a)
        beam('Stone',(px,-.3,pz),(px+random.uniform(-.35,.35),random.uniform(.22,.94),pz),r,.57*r,6)
    box('Moss',x,.16,z,w*1.78,.62,d*1.81)
    for j in range(28):
        px=x+random.uniform(-w,w)
        pz=z+random.uniform(-d,-1)
        h=random.uniform(1.6,5)
        beam('Cypress',(px,.25,pz),(px,h,pz),.12,.02)
        for i in range(29):
            a=i*2.4
            l=h*(.24-.006*i)*random.uniform(.6,1.16)
            y=.35+h*(.26+.025*i)
            beam('Pine',(px,y,pz),(px+l*cos(a),y-.14,pz+l*sin(a)),l*.5,.018,5)
bank(-23,-31,8.9,4.3)
hall(-19,.79,-30,2.46,1.18,5)
hall(-25,.7,-29,2.38,1.44,1)
hall(-29,.7,-30,1.74,1.29,1)
bank(34,-39,7,4)
for i in range(3):hall(28.6+i*4.6,.78,-38+random.uniform(-2,2),random.uniform(1.72,2.43),1.56,1)
# Lake torii with tapered columns, collars and rising ends.
x,z=13.9,-13
for sign in [-1,1]:
    p=x+sign*1.73
    beam('Vermilion',(p,-.15,z),(p-sign*.14,4.31,z),.186,.145,16)
    beam('Stone',(p,-.1,z),(p,.59,z),.22,.21,16)
    beam('Tiles',(p,.58,z),(p,.69,z),.21,.19,16)
    beam('Gilt',(p-sign*.14,4.1,z),(p-sign*.14,4.22,z),.218,.218)
box('Vermilion',x,3.4,z,4.66,.21,.215)
box('Gilt',x,3.79,z+.035,.5,.79,.21)
box('Tiles',x,3.79,z+.07,.44,.71,.21)
for i in range(32):
    a=(i-16)/16
    b=(i-15)/16
    for k,y,w in [('Vermilion',4.25,.15),('Tiles',4.47,.122)]:
        beam(k,(x+3*a,y+.3*a**4,z),(x+3*b,y+.3*b**4,z),w,w,8)
# A footbridge leading away from the left bank.
def bridge(i):
    f=i/32
    return Vector((-21+11*f,.55+sin(pi*f)*1.24,-23+2*f))
for i in range(32):
    a,b=bridge(i),bridge(i+1)
    box('Cypress',*a,.37,.16,1.58)
    for side in [-1,1]:
        if i%2==0:
            box('Vermilion',a.x,a.y+.28,a.z+side*.68,.075,.78,.075)
            beam('Cypress',(a.x,-.16,a.z+side*.63),(a.x,a.y,a.z+side*.63),.075)
        for dy in [.3,.59]:
            shift=Vector((0,dy,.68*side))
            beam('Vermilion',a+shift,b+shift,.046)
bank(-10,-22,1.75,1.46)
hall(-10,.79,-21.7,1.54,1.45,1)
# Removable elements for the wider landscape views. Local origins allow
# boat pitch and rolling stock to move without rebuilding the geometry.
extras={'Skiff':'603a25','Oar':'8d6544','Rails':'373c45','Local':'304455','Cabins':'d8ae66','Falls':'a2c0d1','Cliff':'31433d'}
palette.update(extras)
for side in [-1,1]:
    for j in range(5):
        for i in range(16):
            def hull(i,j):
                a=i/8-1
                return (a*1.71,.058*j+.21*a**4-.03,side*(.22+.045*j)*(1-abs(a)**3.3))
            form('Skiff',[hull(i,j),hull(i,j+1),hull(i+1,j+1),hull(i+1,j)],[(0,1,2,3)])
        beam('Oar',(-1.53,.54,0),(-.36,.26,.42),.029)
for i in [-.9,0,.9]:box('Oar',i,.19,0,.22,.045,.61)
box('Skiff',0,.04,0,2.7,.08,.46)
box('Rails',0,1.18,-42,114,.21,1.45)
for i in range(-18,19):
    box('Rails',i*3,.5,-42,.22,1.56,1.18)
for i in range(4):
    x=i*3.6
    box('Local',x,1.86,-42,3.49,.95,1.22)
    box('Local',x,2.34,-42,3.31,.14,1.1)
    for j in range(7):
        box('Cabins',x+j*.44-1.33,1.96,-41.37,.31,.34,.026)
for i in range(155):
    x=random.uniform(8.8,20.8)
    z=random.uniform(-41.8,-38)
    h=max(.35,(5.8-abs(x-14.8)*.86)*random.uniform(.63,1.28))
    beam('Cliff',(x,-.15,z),(x+random.uniform(-.85,.85),h,z-.4),random.uniform(.48,1.16),random.uniform(.21,.68),6)
    if abs(x-14.8)>1.1 and i%3==0:
        for j in range(16):
            a=j*2.4
            l=(.65-.03*j)*random.uniform(.6,1.18)
            y=h-.04+j*.116
            beam('Cliff',(x,y,z),(x+l*cos(a),y-.12,z+l*sin(a)),l*.55,.018,5)
for i in range(36):
    x=random.gauss(14.8,.26)
    beam('Falls',(x,.37,-37.17),(x+.05,4.65+random.random()*.75,-39.4),random.uniform(.027,.118),.045,5)
for k,(v,f) in parts.items():
    mesh=bpy.data.meshes.new(k)
    def position(x,z,y):
        if k in extras:return (x,z,y)
        if x<0:return (x*.83-3.5,z*.8+9.2,y*.69)
        if z<20:return (x*.87+1.35,z+1.3,y*.83)
        return (x,z,y*.76)
    mesh.from_pydata([position(*p) for p in v],[],f)
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    obj=bpy.data.objects.new(k,mesh)
    bpy.context.scene.collection.objects.link(obj)
    mat=bpy.data.materials.new(k)
    mat.diffuse_color=[(b/255)**2.2 for b in bytes.fromhex(palette[k])]+[1]
    if k in extras:mat.use_backface_culling=False
    mat.use_nodes=True
    bsdf=mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value=mat.diffuse_color[:]
    bsdf.inputs['Roughness'].default_value=.78
    mesh.materials.append(mat)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'SakuraShore.blend'))
bpy.ops.export_scene.gltf(filepath=str(out/'architecture.glb'),export_format='GLB',export_yup=True)
