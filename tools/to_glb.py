import bpy,sys,os
a=sys.argv[sys.argv.index('--')+1:];src,dst=a
bpy.ops.wm.read_factory_settings(use_empty=True)
e=os.path.splitext(src)[1].lower()
if e=='.fbx':bpy.ops.import_scene.fbx(filepath=src,automatic_bone_orientation=False)
elif e=='.blend':bpy.ops.wm.open_mainfile(filepath=src)
elif e=='.dae':bpy.ops.wm.collada_import(filepath=src)
elif e=='.obj':bpy.ops.wm.obj_import(filepath=src)
for o in bpy.data.objects:
    print('OBJ',o.type,o.name,len(o.data.vertices) if o.type=='MESH' else '',[m.name for m in getattr(o.data,'materials',[]) or []] if o.type=='MESH' else '')
    if o.type=='ARMATURE':print('BONES',[b.name for b in o.data.bones])
for m in bpy.data.materials:
    imgs=[n.image.filepath for n in (m.node_tree.nodes if m.node_tree else []) if n.type=='TEX_IMAGE' and n.image]
    print('MAT',m.name,imgs)
print('ACTIONS',[x.name for x in bpy.data.actions])
bpy.ops.export_scene.gltf(filepath=dst,export_format='GLB',export_animations=True)
print('OK',dst)
