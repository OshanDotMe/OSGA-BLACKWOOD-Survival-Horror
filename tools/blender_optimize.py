"""Blender headless optimizer for manually downloaded CC0 GLB models (local Blender only, no network).

Run through `npm run assets:optimize`, or by hand:
  blender -b -P tools/blender_optimize.py -- --input assets-src/downloaded/sedan.glb --name sedan \
          --out public/assets/models --height 1.5 --tris 18000,7000,2500 --tex 1024

Does: import, merge meshes (materials and UVs are kept), weld duplicate vertices, fix normals, make sure a UV map exists,
scale to a real-world height in metres, put the origin at the bottom centre, shrink oversized textures, build LOD0/1/2
with the Decimate modifier, export GLBs and a .meta.json (size, triangle counts) used for collision bounds and the manifest.
Hand retopology and rigging of hero assets remain manual Blender work.
"""
import bpy, bmesh, sys, os, json, argparse
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
p = argparse.ArgumentParser()
p.add_argument('--input', required=True)
p.add_argument('--name', required=True)
p.add_argument('--out', required=True)
p.add_argument('--height', type=float, default=1.0)
p.add_argument('--tris', default='20000,8000,2500')
p.add_argument('--tex', type=int, default=1024)
a = p.parse_args(argv)
targets = [int(t) for t in a.tris.split(',')]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a.input)

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('No meshes found in ' + a.input)

bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
obj.parent = None
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# weld duplicate vertices, fix normals, triangulate (UVs are stored per face corner and survive this)
bm = bmesh.new(); bm.from_mesh(obj.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.00005)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces[:])
bm.to_mesh(obj.data); bm.free()

if not obj.data.uv_layers:
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')

# real-world height (Blender Z is up), origin at bottom centre
bb = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
h = max(v.z for v in bb) - min(v.z for v in bb)
if h > 1e-6:
    s = a.height / h
    obj.scale = (s, s, s)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
bb = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
cx = (max(v.x for v in bb) + min(v.x for v in bb)) / 2
cy = (max(v.y for v in bb) + min(v.y for v in bb)) / 2
obj.location = (-cx, -cy, -min(v.z for v in bb))
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
dims = obj.dimensions   # Blender x, y(depth), z(height)
size = [round(dims.x, 3), round(dims.z, 3), round(dims.y, 3)]   # width, height, depth in glTF axes

for img in bpy.data.images:
    if img.size[0] > a.tex or img.size[1] > a.tex:
        k = a.tex / max(img.size[0], img.size[1])
        img.scale(max(1, int(img.size[0] * k)), max(1, int(img.size[1] * k)))

os.makedirs(a.out, exist_ok=True)

def export(o, path):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                              export_yup=True, export_image_format='AUTO')

base_tris = len(obj.data.polygons)
counts = []
for i, tgt in enumerate(targets):
    lod = obj.copy(); lod.data = obj.data.copy(); bpy.context.collection.objects.link(lod)
    if base_tris > tgt:
        m = lod.modifiers.new('decimate', 'DECIMATE'); m.ratio = max(0.02, tgt / base_tris); m.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = lod
        bpy.ops.object.modifier_apply(modifier=m.name)
    export(lod, os.path.join(a.out, '%s_lod%d.glb' % (a.name, i)))
    counts.append(len(lod.data.polygons))
    print('%s LOD%d: %d tris' % (a.name, i, counts[-1]))
    bpy.data.objects.remove(lod, do_unlink=True)

with open(os.path.join(a.out, '%s.meta.json' % a.name), 'w') as f:
    json.dump({'size': size, 'source': 'downloaded', 'tris': counts}, f)
print('done', a.name, size, counts)
