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
# The cascade is part of the optional shoreline. Coordinates in this block
# use the renderer's Y-up lake space. Keep all other exported meshes untouched.
rand=random.Random(2187)
R=rand.uniform
rock_colors=[]
flow_uv=[]
def colored(vertices,faces,colors):
    form('Cliff',vertices,faces)
    rock_colors.extend(colors)
def tint(color,light):
    return tuple(c*light for c in color)
slate=(.070,.079,.083)
lichen=(.062,.103,.040)
forest=(.014,.050,.031)
def ledge(x,y,z,w,h,d,moss=0.0):
    # Fractured ledges with bevels, tilted beds, and darker undercuts.
    n=10
    vs=[]; cs=[]; faces=[]
    phase=R(0,6.28)
    tilt=R(-.17,.12)
    tone=R(.54,1.18)
    ring=[]
    for i in range(n):
        a=phase+i*math.tau/n
        def corner(v):return math.copysign(abs(v)**.66,v)
        ring.append((corner(cos(a))*R(.87,1.13),corner(sin(a))*R(.87,1.13)))
    for j,(radius,level) in enumerate([(.73,-1.),(.98,-.61),(1.,.32),(.82,.86),(.43,1.)]):
        for i,(u,v) in enumerate(ring):
            X=u*radius+R(-.085,.085)
            vs.append((x+w*(X+.105*level), y+h*(level+R(-.13,.13))+tilt*X*w,z+d*v*radius))
            c=lichen if j>=3 and rand.random()<moss else slate
            cs.append(tint(c,tone*(.34+j*.19)*R(.68,1.13)))
            if j:
                p=(j-1)*n+i;q=(j-1)*n+(i+1)%n
                faces.extend([(p,q,q+n),(p,q+n,p+n)])
    faces.extend([tuple(range(n)),tuple(range(4*n,5*n))])
    colored(vs,faces,cs)
def fir(x,y,z,h):
    # Irregular overlapping fans around a central stem.
    vs=[]; cs=[]; fs=[]
    light=R(.52,1.42)
    for i in range(33):
        f=i/33
        a=i*2.4
        length=(1-f)**.8*h*R(.13,.25)
        level=y+h*(.12+.86*f)
        base=len(vs)
        vs.append((x,level+.17*h,z))
        cs.append(tint(forest,.42*light))
        for j in range(6):
            r=length*R(.54,1.1)
            b=a+(j-2.5)*.32
            vs.append((x+cos(b)*r,level+R(-.35,.08)*r,z+sin(b)*r))
            cs.append(tint(forest,light*R(.71,1.24)))
            if j:fs.append((base,base+j,base+j+1))
    colored(vs,fs,cs)

# Build the two lips from overlapping stone shelves. The upper stream
# lands in a basin, then divides around the projecting lower rock.
ledge(15.7,2.52,-41.5,2.7,2.91,1.48,.48)
ledge(15.32,1.,-39.45,2.67,1.21,1.33,.65)
for side in [-1,1]:
    for j in range(12):
        r=1.12+j*.52
        x=15.56+r*side
        top=max(.10,(6.0+.36*side-r*.79)+.69*sin(r*1.74+side)+R(-.48,.55))
        front=-39.1+R(-.64,.54)
        if side==1:top*=1.08
        # Stagger the upper contour and break up the vertical walls.
        for row in range(6):
            y=top*(row+.2)/6
            ledge(x+R(-.22,.22),y,front-1.62+row*.065,
                  R(.46,.87),max(.22,top*.138),R(1.48,2.14),.85 if row==5 else .21)
        for k in range(3):
            fir(x+R(-.51,.51),top*.9,front-R(.5,2.1),R(.62,2.61))
        if j!=0:
            for k in range(5):
                y=R(0.,top*.95)
                ledge(x,y,front+.46,R(.36,.96),R(.21,.65),R(.59,1.31),.67)
        for k in range(6):
            w=R(.25,.94)
            shore_x=x+R(-.2,.2)
            if r<2.:shore_x+=.94*side
            ledge(shore_x,.07,front+R(.72,2.85),w,w*R(.46,.92),w*R(.81,1.32),.56)
        if r>2.5:
            for k in range(2):
                fir(x+R(-.43,.43),.23,front+R(.65,1.88),R(.89,2.65))
for j in range(58):
    sign=rand.choice([-1,1])
    x=15.28+sign*R(2.23,6.2)
    ledge(x,.04,-36.9+R(-.8,.97),R(.16,.69),R(.12,.44),R(.22,.73),.35)
ledge(15.54,1.73,-38.09,.31,.52,.59,.39)
ledge(14.05,.59,-37.84,.38,.55,.54,.38)
ledge(17.05,.31,-37.47,.44,.42,.58,.21)

# Smaller talus, roots and moss clumps soften the edges of the terraces.
for j in range(144):
    sign=rand.choice([-1,1])
    x=15.4+sign*R(1.25,5.82)
    y=max(.1,5.52-abs(x-15.56)*.82)*R(.48,1.0)
    ledge(x,y,-39.1+R(-.72,.27),R(.15,.48),R(.14,.49),R(.37,.89),.79)
for x,y,z,h in [(14.2,4.8,-40.,1.31),(16.98,5.7,-40.,1.02),(12.9,3.7,-38.8,1.03),
                (13.4,2.11,-38.39,1.12),(17.82,2.36,-38.45,1.57),(18.41,2.13,-38.4,1.36)]:
    fir(x,y,z,h)
    ledge(x,y-.14,z,.53,.28,.58,.93)
# Each t is proportional to elapsed time in free fall, not height.
# Width and breakup increase downstream. The UVs carry the same clock to GLSL.
def chute(x0,x1,y0,y1,z0,z1,w0,w1,seed):
    cols,rows=20,19
    vs=[]; fs=[]
    for j in range(rows+1):
        t=j/rows
        for i in range(cols+1):
            u=i/cols
            edge=(u-.5)
            ripple=sin(u*20+seed)*.032+cos(u*42+seed)*.027
            x=x0+(x1-x0)*t+edge*(w0+(w1-w0)*t**1.7)+ripple*sin(t*5+seed)
            y=y0+(y1-y0)*(.087*t+.913*t*t)+ripple*(1.-t)
            z=z0+(z1-z0)*t+ripple*1.54+.042*sin(17*u+2*t+seed)-edge*edge*.38
            vs.append((x,y,z))
            flow_uv.append((u,1.-t))
            if i and j:
                a=j*(cols+1)+i
                fs.append((a-cols-2,a-cols-1,a,a-1))
    form('Falls',vs,fs)
chute(15.65,15.38,5.76,2.12,-40.69,-38.52,1.51,1.77,1.)
chute(16.63,16.37,5.63,2.,-40.51,-38.55,.32,.46,2.)
chute(14.76,14.43,5.47,2.04,-40.33,-38.43,.18,.39,7.)
chute(14.96,14.71,2.42,-.10,-38.95,-36.60,1.15,1.68,4.)
chute(16.03,16.13,2.37,-.08,-38.93,-36.92,.65,1.01,6.)
chute(15.49,15.58,2.24,-.05,-38.45,-36.54,.21,.37,9.)
assert len(rock_colors)==len(parts['Cliff'][0]) and len(flow_uv)==len(parts['Falls'][0])

for k,(v,f) in parts.items():
    mesh=bpy.data.meshes.new(k)
    def position(x,z,y):
        if k in ('Cliff','Falls'):return (x-.78,z,y)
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
    if k=='Cliff':
        for face in mesh.polygons:face.use_smooth=True
        colors=mesh.color_attributes.new(name='StoneTint',type='FLOAT_COLOR',domain='POINT')
        for i,c in enumerate(rock_colors):
            colors.data[i].color=(*c,1.)
        mesh.color_attributes.active_color_index=0
        mesh.color_attributes.render_color_index=0
    if k=='Falls':
        channel=mesh.uv_layers.new(name='Flow')
        for loop in mesh.loops:
            channel.data[loop.index].uv=flow_uv[loop.vertex_index]
        for face in mesh.polygons:face.use_smooth=True
    obj=bpy.data.objects.new(k,mesh)
    bpy.context.scene.collection.objects.link(obj)
    mat=bpy.data.materials.new(k)
    mat.diffuse_color=[(b/255)**2.2 for b in bytes.fromhex(palette[k])]+[1]
    if k in extras:mat.use_backface_culling=False
    mat.use_nodes=True
    bsdf=mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value=mat.diffuse_color[:]
    bsdf.inputs['Roughness'].default_value=.78
    if k=='Cliff':
        bsdf.inputs['Base Color'].default_value=(1.,1.,1.,1.)
        colors=mat.node_tree.nodes.new('ShaderNodeVertexColor')
        colors.layer_name='StoneTint'
        mat.node_tree.links.new(colors.outputs[0],bsdf.inputs['Base Color'])
    if k=='Falls':
        bsdf.inputs['Base Color'].default_value=(.63,.79,.85,1.)
        bsdf.inputs['Roughness'].default_value=.32
    mesh.materials.append(mat)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'SakuraShore.blend'))
bpy.ops.export_scene.gltf(filepath=str(out/'architecture.glb'),export_format='GLB',export_yup=True)

