import bpy,sys,os
a=sys.argv[sys.argv.index('--')+1:];src,dst,target=a[0],a[1],int(a[2])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ms=[o for o in bpy.data.objects if o.type=='MESH']
tot=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in ms)
r=min(1.0,target/max(1,tot))
for o in ms:
    if r>=.98:break
    bpy.context.view_layer.objects.active=o
    m=o.modifiers.new('dec','DECIMATE');m.ratio=r;m.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier='dec')
new=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in ms)
print('TRIS',os.path.basename(src),tot,'->',new)
os.makedirs(os.path.dirname(dst),exist_ok=True)
bpy.ops.export_scene.gltf(filepath=dst,export_format='GLTF_SEPARATE',export_apply=True,export_animations=False)
print('OK',dst)
