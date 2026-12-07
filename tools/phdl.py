import json,subprocess,sys,os
UA='Mozilla/5.0 paf-tools'
def get(u,o=None):
    a=['curl','-sL','-A',UA,u]+(['-o',o] if o else [])
    r=subprocess.run(a,capture_output=True);return r.stdout
for k in sys.argv[2:]:
    d=os.path.join(sys.argv[1],k);os.makedirs(d,exist_ok=True)
    f=json.loads(get('https://api.polyhaven.com/files/'+k));g=f['gltf']['1k']['gltf']
    get(g['url'],os.path.join(d,os.path.basename(g['url'])))
    for rel,v in g.get('include',{}).items():
        p=os.path.join(d,rel);os.makedirs(os.path.dirname(p),exist_ok=True);get(v['url'],p)
    print(k,sum(os.path.getsize(os.path.join(r,x)) for r,_,fs in os.walk(d) for x in fs)//1024,'KB')
