"""Embarque les polices de l'interface dans l'APK (jeu 100 % hors ligne, aucune requête vers Google au lancement).

Lancé par GitHub Actions avant la compilation de l'APK : télécharge les polices (licence SIL OFL 1.1) depuis
Google Fonts, sous-ensembles latin et latin-ext seulement, et écrit www/fonts/fonts.css + les fichiers .woff2.
En cas d'échec réseau, le fichier fonts.css existant est conservé : le jeu retombe sur les polices du système.
Usage : python3 tools/fonts.py www/fonts
"""
import os, re, sys, urllib.request

FAM = 'family=Lilita+One&family=Nunito:wght@600;800;900&family=Rajdhani:wght@600;700&family=Barlow+Condensed:wght@600;700;800&display=swap'
UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36'
KEEP = ('latin', 'latin-ext')

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=30).read()

def main(out):
    try:
        css = get('https://fonts.googleapis.com/css2?' + FAM).decode()
    except Exception as e:
        print('polices : téléchargement impossible, polices système conservées :', e); return
    blocks = re.findall(r'/\* ([a-z-]+) \*/\s*(@font-face\s*{[^}]*})', css)
    os.makedirs(out, exist_ok=True); res = ['/* Polices SIL Open Font License 1.1 : Lilita One, Nunito, Rajdhani, Barlow Condensed (Google Fonts). */']; n = 0
    for sub, b in blocks:
        if sub not in KEEP: continue
        url = re.search(r'url\((https://[^)]+\.woff2)\)', b).group(1)
        fam = re.search(r"font-family: '([^']+)'", b).group(1).replace(' ', '')
        w = re.search(r'font-weight: (\d+)', b).group(1)
        name = f'{fam}-{w}-{sub}.woff2'
        if not os.path.exists(os.path.join(out, name)):
            open(os.path.join(out, name), 'wb').write(get(url))
        res.append(b.replace(url, name)); n += 1
    if not n:
        print('polices : aucune trouvée, polices système conservées'); return
    open(os.path.join(out, 'fonts.css'), 'w').write('\n'.join(res) + '\n')
    tot = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out))
    print(f'polices : {n} fichiers, {tot // 1024} Ko')

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'www/fonts')
