"""Run with Blender 5.3 in background, passing the original GLB directory and output directory after --.
Use a copy of Stillwater.blend as the input. The source geometry is never overwritten."""
from pathlib import Path
import sys, bpy, math, random
import numpy as np
from mathutils import noise, Vector, kdtree
from mathutils.bvhtree import BVHTree
source, out = [Path(x).resolve() for x in sys.argv[sys.argv.index('--')+1:]]
out.mkdir(exist_ok=True)
from math import sin, cos, tau

def export(name, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.export_scene.gltf(filepath=str(out/name),export_format='GLB',use_selection=True,
        export_animations=False,export_apply=True,export_cameras=False,export_lights=False)

# Preserve Geometry Nodes order and exact positions. Fit local crown normals to the
# gradient of a two-scale Gaussian density, and measure overhead light interception.
positions=np.fromfile(source/'blossom_instances.bin','<f4').reshape(-1,12)[:,:3].copy()
canopy=next(ob for ob in bpy.context.scene.objects if 'April bloom' in ob.name)
assert len(canopy.data.vertices)==len(positions)
tree=kdtree.KDTree(len(positions))
for i,p in enumerate(positions): tree.insert(p,i)
tree.balance()
samples=np.empty((len(positions),4),dtype=np.float32)
for i,p in enumerate(positions):
    ids=[idx for _,idx,_ in tree.find_range(p,1.18)]
    v=p-positions[ids]
    r=(v*v).sum(axis=1)
    weights=(np.exp(-r*6.1)+.085*np.exp(-r*1.95))
    normal=(v*weights[:,None]).sum(axis=0)
    normal[1]+=.47
    normal/=max(.0001,np.linalg.norm(normal))
    overhead=np.exp(-((v[:,0]**2+v[:,2]**2)*12+v[:,1]**2*1.5))*(v[:,1]<-.025)
    exposure=.31+.69*math.exp(-float(overhead.sum())*.112)
    samples[i]=(*normal,exposure)
samples.tofile(out/'crown.bin')
print('Crown sunlight',np.percentile(samples[:,3],[10,50,90]),flush=True)

# Fit a shallow bed to the actual exported rock and soil surfaces.
bpy.ops.import_scene.gltf(filepath=str(source/'island.glb'))
verts=[];faces=[]
for ob in bpy.context.selected_objects:
    if ob.type!='MESH':continue
    offset=len(verts)
    verts.extend([ob.matrix_world@v.co for v in ob.data.vertices])
    faces.extend([[offset+i for i in p.vertices] for p in ob.data.polygons])
shore=BVHTree.FromPolygons(verts,faces)
def surface(x,y):
    return shore.ray_cast((x,y,3),(0,0,-1),6)[0]
N=256
bed=np.zeros((N,N),dtype=np.uint8)
for j in range(N):
    for i in range(N):
        x=((i+.5)/N-.5)*16
        y=(.5-(j+.5)/N)*16
        hit=surface(x,y)
        if hit is not None:
            bed[j,i]=round(255*min(1,max(0,1+hit.z/1.45)))
bed.tofile(out/'shore.bin')
# Fallen petals rest on the actual top faces of the island, including protruding stone.
rng=random.Random(4401)
v=[];f=[]
for i in range(950):
    x,y=rng.uniform(-4.2,4.2),rng.uniform(-3,3)
    hit=surface(x,y)
    if hit is None or hit.z<.035 or math.hypot(x,y)<.76:continue
    n=shore.find_nearest(hit)[1]
    if n.z<.6:continue
    a=rng.uniform(0,tau)
    u=n.orthogonal().normalized()
    d=u*cos(a)+n.cross(u)*sin(a)
    w=n.cross(d)
    size=rng.uniform(.023,.048)
    start=len(v)
    for l,b,h in [(0,0,0),(.56,-.42,.12),(1,-.27,.17),(.87,0,.14),(1,.32,.14),(.55,.45,.11),(.61,0,.025)]:
        v.append(hit+n*.004+size*(d*l+w*b+n*h))
    for k in range(6):f.append((start+k,start+(k+1)%6,start+6))
mesh=bpy.data.meshes.new('Petal litter')
mesh.from_pydata(v,[],f);mesh.update()
ob=bpy.data.objects.new('Shore petals',mesh);bpy.context.scene.collection.objects.link(ob)
mat=bpy.data.materials.new('Blush silk');mat.diffuse_color=(.95,.38,.55,1);mat.roughness=.71
ob.data.materials.append(mat)
export('shore_petals.glb',[ob])

# Work on the original GLB mesh copies. Small continuous offsets keep UV seams
# together. Preserve all embedded PBR maps, node names and authored proportions.
for name in ['tree_wood','island']:
    bpy.ops.import_scene.gltf(filepath=str(source/(name+'.glb')))
    group=[ob for ob in bpy.context.selected_objects if ob.type=='MESH']
    for ob in group:
        if 'Spurs' in ob.name or 'Floor' in ob.name:continue
        rock=name=='island'
        for vert in ob.data.vertices:
            p=vert.co.copy()
            m=.011 if rock else .006*max(.12,1-p.z*.14)
            scale=6 if rock else 11
            vert.co+=noise.noise_vector((p.x*scale,p.y*scale,p.z*scale*(1 if rock else .34)),noise_basis='PERLIN_NEW')*m
        ob.data.update()
    export(name+'_detail.glb',group)


# Densify the folded ridges locally. Preserve the near tree roots and lake edge.
import bmesh
bpy.ops.import_scene.gltf(filepath=str(source/'mountains.glb'))
ridges=[o for o in bpy.context.selected_objects if o.type=='MESH']
for ob in ridges:
    layer=int(ob.name.split('_')[-1][0])
    bm=bmesh.new()
    bm.from_mesh(ob.data)
    span=[64,121,228,398][layer]
    if layer>0:
        edges=[e for e in bm.edges if min(v.co.z for v in e.verts)>span*.048 and abs(e.verts[0].co.x)<span*.71]
        bmesh.ops.subdivide_edges(bm,edges=edges,cuts=1,smooth=.32,use_grid_fill=True)
    for v in bm.verts:
        p=v.co.copy()
        strength=min(1,max(0,p.z/span-.035)*12)*(.001 if layer<2 else .009)
        n=noise.fractal(Vector((p.x+.44*p.z,p.y,p.z*.6))*36/span, .95,2,4,noise_basis='PERLIN_NEW')
        v.co.z+=strength*span*(n-.43*abs(n))
    bm.normal_update()
    bm.to_mesh(ob.data);bm.free()
    for face in ob.data.polygons:face.use_smooth=True
export('ridges.glb',ridges)

# Tiered, tapered boughs, irregular skirts, and four seed families for the near belt.
cedars=[]
for variant in range(4):
    v=[];f=[]
    radius=[.175,.135,.141,.189][variant]
    phase=rng.uniform(0,tau)
    for tier in range(9):
        base=.066+tier*.091
        ht=min(1-base,.25+rng.uniform(-.033,.02))
        if tier==8:ht=1-base
        width=radius*(1-base)**.73*rng.uniform(.86,1.14)
        start=len(v)
        phase+=2.399
        for k in range(10):
            ang=phase+tau*k/10
            r=width*rng.uniform(.72,1.19)
            v.append((cos(ang)*r,sin(ang)*r,base+rng.uniform(-.062,.046)*(1-base)))
        v.append((0,0,base+ht))
        for k in range(10):f.append((start+k,start+(k+1)%10,start+10))
    mesh=bpy.data.meshes.new('Cedar crown %d'%variant)
    mesh.from_pydata(v,[],f);mesh.update()
    for face in mesh.polygons:face.use_smooth=True
    ob=bpy.data.objects.new('Cedar_Lake_%d'%variant,mesh);bpy.context.scene.collection.objects.link(ob)
    cedars.append(ob)
export('cedars_lake.glb',cedars)

