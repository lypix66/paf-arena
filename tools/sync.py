"""Copie le jeu (fichier unique) vers www/index.html pour l'APK : en-tête HTML complet + three.min.js local."""
import sys, pathlib
src = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
head = ('<!doctype html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">\n'
        '<meta name="theme-color" content="#0b0d14">\n')
cdn = '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
assert cdn in src
out = head + src.replace(cdn, '<script src="three.min.js"></script>') + '\n</html>\n'
pathlib.Path(__file__).resolve().parent.parent.joinpath('www/index.html').write_text(out, encoding='utf-8')
print('www/index.html', len(out))
