import bpy,sys
a=sys.argv[sys.argv.index('--')+1:];src,dst,ratio=a[0],a[1],float(a[2])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src,automatic_bone_orientation=False)
for o in bpy.data.objects:
    if o.type!='MESH':continue
    bpy.context.view_layer.objects.active=o
    m=o.modifiers.new('dec','DECIMATE');m.ratio=ratio;m.use_collapse_triangulate=True
    while o.modifiers[0].name!='dec':bpy.ops.object.modifier_move_up(modifier='dec')
    bpy.ops.object.modifier_apply(modifier='dec')
    print('TRIS',o.name,sum(len(p.vertices)-2 for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath=dst,export_format='GLB',export_animations=False)
print('OK',dst)
