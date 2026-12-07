import bpy,sys,os,glob
a=sys.argv[sys.argv.index('--')+1:];src,dst=a
root=os.path.dirname(src)
bpy.ops.wm.read_factory_settings(use_empty=True)
e=os.path.splitext(src)[1].lower()
if e=='.blend':bpy.ops.wm.open_mainfile(filepath=src)
elif e=='.fbx':bpy.ops.import_scene.fbx(filepath=src)
elif e=='.obj':bpy.ops.wm.obj_import(filepath=src)
elif e=='.dae':bpy.ops.wm.collada_import(filepath=src)
elif e in('.glb','.gltf'):bpy.ops.import_scene.gltf(filepath=src)
allf={}
for f in glob.glob(os.path.join(os.path.dirname(os.path.dirname(src)) if False else root,'**','*'),recursive=True):allf.setdefault(os.path.basename(f).lower(),f)
for f in glob.glob(os.path.join(os.environ.get('XROOT',root),'**','*'),recursive=True):allf.setdefault(os.path.basename(f).lower(),f)
for im in bpy.data.images:
    if im.packed_file:print('IMG packed',im.name);continue
    p=bpy.path.abspath(im.filepath)
    if not os.path.exists(p):
        b=os.path.basename(p.replace('\\','/')).lower()
        if b in allf:im.filepath=allf[b];im.reload();print('IMG relink',b)
        else:print('IMG MISSING',im.filepath)
    else:print('IMG ok',p)
for o in list(bpy.data.objects):
    if o.type in('CAMERA','LIGHT'):bpy.data.objects.remove(o)
for o in bpy.data.objects:
    if o.type=='MESH':print('OBJ',o.name,len(o.data.polygons),'polys mods',[m.type for m in o.modifiers],'mats',[m.name for m in o.data.materials if m],'dims',[round(x,3) for x in o.dimensions],'hidden',o.hide_render)
for m in bpy.data.materials:
    if m.node_tree:print('MAT',m.name,[(n.type,n.image.name if getattr(n,'image',None) else '') for n in m.node_tree.nodes if n.type in('TEX_IMAGE','BSDF_PRINCIPLED')])
os.makedirs(os.path.dirname(dst),exist_ok=True)
bpy.ops.export_scene.gltf(filepath=dst,export_format='GLTF_SEPARATE',export_apply=True,export_animations=False,use_renderable=True)
print('OK',dst)
