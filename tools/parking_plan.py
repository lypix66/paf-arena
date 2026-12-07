#!/usr/bin/env python3
"""Plan de référence de la carte « Parking Central » (2 niveaux) pour PAF ARENA.

Génère les grilles ASCII des deux niveaux, vérifie la symétrie centrale (rotation 180° par niveau),
exporte un JSON exploitable par le futur constructeur (buildParking) et dessine les plans en PNG.

    python3 tools/parking_plan.py            # écrit docs/level-design/parking_*.{json,png} et affiche les grilles

Repère : grille de cellules CS = 3 m, colonnes c (axe x, ouest→est), rangées r (axe z, nord→sud).
Centre de cellule : x = (c - COLS/2 + .5) * 3, z = (r - ROWS/2 + .5) * 3 (identique à buildMap).
Niveau P-2 (bas) : sol y = 0. Niveau P-1 (haut) : sol y = 3,2. Plafond P-1 : sous-face y = 6,1.
"""
import json, os, sys

COLS, ROWS, CS = 28, 18, 3.0
LEVEL_Y = {'P2': 0.0, 'P1': 3.2}
SLAB = 0.3            # épaisseur de dalle (sous-face P-1 = 2,9 ; hauteur libre 2,9 m sur chaque niveau)
CEIL_TOP = 6.1        # sous-face de la dalle haute (toit de P-1)

LEGEND = {
 '#': "mur : bord = voile béton plein 4,6 m ; intérieur = cloison béton 30 cm le long des axes (règle « murs fins » du Bourg)",
 '.': "sol praticable (allée, voie)",
 '_': "passage piéton marqué (praticable, zébras)",
 '-': "place vide (praticable, marquage au sol)",
 'v': "voiture garée (berline/citadine) : bloc 1,85 × 4,5 × 1,45 m, couverture accroupi",
 'V': "utilitaire / SUV / voiture bâchée : bloc 2,0 × 5,0 × 2,1 m, couverture debout",
 'R': "rampe (praticable, hauteur interpolée entre les deux niveaux)",
 'O': "trémie : vide au-dessus de la rampe, garde-corps 1,1 m sur les bords non raccordés",
 'S': "cage d'escalier (volée + paliers)",
 'D': "porte coupe-feu (praticable, battant décoratif ouvert)",
 'L': "hall ascenseurs (praticable, sol carrelé, éclairage blanc)",
 'K': "îlot de bornes (paiement / recharge) : bloc 2,2 × 1,4 × 1,15 m",
 'b': "séparateur béton (type GBA) 0,75 × 2,85 × 1,0 m",
 'm': "armoire électrique / pompe : bloc 0,9 × 2,4 × 2,0 m",
 'w': "flaque / sol mouillé (praticable, décor : rugosité basse)",
 '1': "apparition équipe A (praticable)",
 '2': "apparition équipe B (praticable)",
 '*': "apparition « chacun pour soi » (praticable)",
}
WALK = set('._-RDLw12*')

def blank():
    g = [['.'] * COLS for _ in range(ROWS)]
    for c in range(COLS):
        g[0][c] = g[ROWS - 1][c] = '#'
    for r in range(ROWS):
        g[r][0] = g[r][COLS - 1] = '#'
    return g

def sym(r, c):
    """rotation de 180° autour du centre du niveau"""
    return ROWS - 1 - r, COLS - 1 - c

def put(g, r, c, ch, mirror=True, mch=None):
    g[r][c] = ch
    if mirror:
        rr, cc = sym(r, c)
        g[rr][cc] = mch or ch

# occupation des places (index 0 = colonne 4 … index 19 = colonne 23) ; la bande opposée est la rotation
STALLS = {
 'P1': {'north': "v-vVv--vv-v-vV-vv-Vv", 'central': "vV-vv-v_v--v_v-vvV-v"},
 'P2': {'north': "V--v-V-v--V-v--vV--v", 'central': "v--V-v-_V--v_-v--v-V"},
}

def level(name):
    g = blank()
    top = name == 'P1'
    # coins : escalier S1 (NO) / local technique (NE) ; la rotation donne S2 (SE) / local technique (SO)
    for r in (1, 2):
        put(g, r, 1, 'S'); put(g, r, 2, 'S')
        put(g, r, 25, 'm'); put(g, r, 26, '.' if top else 'w')
    put(g, 2, 2, 'D')                      # sortie de S1 vers l'allée nord
    put(g, 2, 26, 'D')                     # porte du local technique NE
    for r in (1, 2):
        put(g, r, 3, '#'); put(g, r, 24, '#')
    # bandes de stationnement nord (r1-2) et sud (r15-16, par rotation)
    s = STALLS[name]['north']
    for i, ch in enumerate(s):
        c = 4 + i
        put(g, 1, c, ch); put(g, 2, c, ch if ch in 'vV' else '-')
    # allées principales r3-4 / r13-14 : déjà praticables ; obstacles symétriques
    put(g, 4, 7, 'v')                      # voiture mal garée dans l'allée
    put(g, 3, 19, 'V')                     # utilitaire en double file
    put(g, 4, 13, 'K'); put(g, 4, 14, 'K')  # îlot de bornes au passage piéton central
    # bande centrale nord r5-6 (dos au noyau / aux rampes), rotation → r11-12
    s = STALLS[name]['central']
    for i, ch in enumerate(s):
        c = 4 + i
        if c in (11, 16):
            put(g, 5, c, '_'); put(g, 6, c, '_')
        else:
            put(g, 5, c, ch if ch in 'vV' else '-'); put(g, 6, c, ch if ch in 'vV' else '-')
    # épine centrale r7-10 : rampes, noyau, voies de service
    for c in range(4, 11):                 # rampe R1 (r7-8) ; R2 = rotation (r9-10, c17-23)
        for r in (7, 8):
            put(g, r, c, 'O' if (top and c <= 9) else 'R')
    for c in range(12, 16):                # noyau technique + escalier de service S3
        put(g, 7, c, '#')
    for r in (8,):
        put(g, r, 12, 'D'); put(g, r, 13, 'S'); put(g, r, 14, 'S'); put(g, r, 15, 'D')
    put(g, 8, 20, 'b')                     # séparateur sur la voie de service est
    put(g, 7, 22, 'v' if top else 'V')
    if not top:
        put(g, 8, 17, 'w'); put(g, 3, 9, 'w')
    # halls ascenseurs ouest (c1-2) / est (c25-26) r7-10 (la rotation donne l'autre hall)
    for r in (7, 8):
        for c in (1, 2, 25, 26):
            put(g, r, c, 'L')
    # apparitions
    if top:
        for r in (7, 8, 9, 10):
            g[r][1] = '1'; g[r][26] = '2'
        for r in (8, 9):
            g[r][2] = '1'; g[r][25] = '2'
    for (r, c) in ([(3, 5), (14, 11), (10, 6)] if top else [(4, 10), (9, 3), (13, 15), (3, 21)]):
        put(g, r, c, '*')
    return g

def check(g, name):
    errs = []
    for r in range(ROWS):
        for c in range(COLS):
            a = g[r][c]; rr, cc = sym(r, c); b = g[rr][cc]
            if {a, b} <= set('12'):
                continue
            if a != b:
                errs.append(f"{name}: asymétrie r{r}c{c} '{a}' ≠ r{rr}c{cc} '{b}'")
    assert all(len(row) == COLS for row in g)
    return errs

def plan_png(grids, path):
    from PIL import Image, ImageDraw
    px, pad, gap = 22, 30, 40
    W = COLS * px + 2 * pad
    H = 2 * ROWS * px + 2 * pad + gap + 40
    im = Image.new('RGB', (W, H), (24, 26, 30)); d = ImageDraw.Draw(im)
    col = {'#': (150, 150, 150), '.': (70, 74, 82), '_': (200, 200, 120), '-': (60, 90, 70), 'v': (60, 110, 200), 'V': (40, 70, 150),
           'R': (230, 150, 40), 'O': (20, 20, 20), 'S': (180, 80, 200), 'D': (240, 240, 240), 'L': (120, 200, 230), 'K': (200, 60, 60),
           'b': (200, 200, 200), 'm': (220, 200, 60), 'w': (60, 100, 140), '1': (60, 200, 90), '2': (230, 70, 70), '*': (255, 255, 255)}
    for k, (name, g) in enumerate(grids):
        oy = pad + 20 + k * (ROWS * px + gap)
        d.text((pad, oy - 18), f"{name}  (sol y = {LEVEL_Y[name]} m)  - 1 case = 3 m, nord en haut", fill=(230, 230, 230))
        for r in range(ROWS):
            for c in range(COLS):
                ch = g[r][c]; x0 = pad + c * px; y0 = oy + r * px
                d.rectangle([x0, y0, x0 + px - 1, y0 + px - 1], fill=col.get(ch, (255, 0, 255)))
                if ch not in '.#-':
                    d.text((x0 + 7, y0 + 5), ch, fill=(0, 0, 0) if ch not in 'OV' else (255, 255, 255))
        for cx in PILLARS_X:
            for rz in PILLARS_Z:
                x = pad + cx * px; y = oy + rz * px
                d.rectangle([x - 4, y - 4, x + 4, y + 4], fill=(255, 210, 0))
    im.save(path)

# poteaux 0,8 × 0,8 m centrés sur les intersections de grille (bords de cellules)
PILLARS_X = [4, 7, 10, 13, 15, 18, 21, 24]
PILLARS_Z = [3, 7, 11, 15]

if __name__ == '__main__':
    out = os.path.join(os.path.dirname(__file__), '..', 'docs', 'level-design')
    os.makedirs(out, exist_ok=True)
    G = {n: level(n) for n in ('P1', 'P2')}
    errs = [e for n in G for e in check(G[n], n)]
    for n in ('P1', 'P2'):
        print(f"--- {n} ---   " + ''.join(str(c % 10) for c in range(COLS)))
        for r, row in enumerate(G[n]):
            print(f"r{r:02d} {''.join(row)}")
    if errs:
        print('\n'.join(errs)); sys.exit(1)
    data = {'id': 'parking', 'cols': COLS, 'rows': ROWS, 'cs': CS, 'levelY': LEVEL_Y, 'slab': SLAB, 'ceilTop': CEIL_TOP,
            'pillars': {'x_edges': PILLARS_X, 'z_edges': PILLARS_Z, 'size': 0.8},
            'grids': {n: [''.join(r) for r in G[n]] for n in G}, 'legend': LEGEND, 'walk': ''.join(sorted(WALK))}
    with open(os.path.join(out, 'parking_grid.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    plan_png([('P1', G['P1']), ('P2', G['P2'])], os.path.join(out, 'parking_plan.png'))
    print('\nOK : symétrie vérifiée, parking_grid.json et parking_plan.png écrits')
