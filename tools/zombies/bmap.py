import json
M=[
#  0         1         2
#  012345678901234567890123456789
  "##############################",
  "#S.B..B..B..S#K..T...TK#k#k#k#",
  "#l..........l#..l....l.#.#.#.#",
  "#..B..B..B...#K..T...TK#|#|#|#",
  "#S..........S#.........#.....#",
  "########+#####K..l...K.#....l#",
  "#...........######+#####.....#",
  "#.l..c...l.............+.....#",
  "#....h.......l.........#....o#",
  "###+####..pp.....pp..#########",
  "#D....#..............#.......#",
  "#..l..+..h...l....h..+..G.G..#",
  "#D....#..............#..l....#",
  "#.....#..pp.....pp...#..G.G..#",
  "#######......o.......#.......#",
  "#..x.c#..h........h..##+######",
  "#.l...+.....l.............l..#",
  "#P..P.#....##.###.....c..x...#",
  "#.....#.11.#...k#..l.......PP#",
  "#P.l..#.11.#.l..#.......c..PP#",
  "##############################"]
R=len(M);C=len(M[0]);assert all(len(r)==C for r in M),[len(r) for r in M]
W=set('.12+l')
walk=[[ch in W and ch!='+' for ch in r] for r in M]
def regions():
    rid=[[-1]*C for _ in range(R)];n=0;sz=[]
    for r in range(R):
        for c in range(C):
            if walk[r][c] and rid[r][c]<0:
                st=[(r,c)];rid[r][c]=n;k=0
                while st:
                    a,b=st.pop();k+=1
                    for dr,dc in ((1,0),(-1,0),(0,1),(0,-1)):
                        y,x=a+dr,b+dc
                        if 0<=y<R and 0<=x<C and walk[y][x] and rid[y][x]<0:rid[y][x]=n;st.append((y,x))
                sz.append(k);n+=1
    return rid,sz
rid,sz=regions();home=max(range(len(sz)),key=lambda i:sz[i])
print(R,'x',C,'regions',sz,'home',home)
sp=[(r,c) for r in range(R) for c in range(C) if M[r][c]=='1'];print('spawn region',set(rid[r][c] for r,c in sp))
for r in range(R):
    for c in range(C):
        if M[r][c]=='+':
            ns=M[r][c-1]=='#' and M[r][c+1]=='#';ew=M[r-1][c]=='#' and M[r+1][c]=='#'
            nb=set();[nb.add(rid[y][x]) for y,x in ((r-1,c),(r+1,c),(r,c-1),(r,c+1)) if walk[y][x]]
            print('door',r,c,'ns' if ns else 'ew' if ew else 'BAD',nb)
# toutes les zones joignables quand les portes sont ouvertes ?
walk=[[ch in W for ch in r] for r in M];rid2,sz2=regions();print('open regions',sz2)
json.dump(M,open('bmap.json','w'))
