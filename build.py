#!/usr/bin/env python3
"""Concatenate src/ into one self-contained index.html and stamp the service worker cache version."""
import glob, hashlib, os, re
root = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(root, 'src')
css = open(f'{src}/style.css', encoding='utf-8').read()
body = open(f'{src}/body.html', encoding='utf-8').read()
js = '\n'.join(open(f, encoding='utf-8').read() for f in sorted(glob.glob(f'{src}/*.js')))
html=f'''<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>Photo Studio</title>
<meta name="description" content="Offline photo library, editor, print layout and passport photo studio. Everything runs on your device.">
<meta name="theme-color" content="#2563eb">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Photo Studio">
<script>if(/^https?:$/.test(location.protocol)){{var l=document.createElement('link');l.rel='manifest';l.href='manifest.webmanifest';document.head.appendChild(l);}}</script>
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Crect width='24' height='24' rx='6' fill='%232563eb'/%3E%3Cpath d='M6 7h12v10H6zM9 10h.01M18 14l-3-3-7 6' stroke='white' fill='none' stroke-width='1.6'/%3E%3C/svg%3E">
<style>
{css}
</style>
</head>
<body>
{body}
<script>
{js}
</script>
</body>
</html>
'''
out = os.path.join(root, 'index.html')
open(out, 'w', encoding='utf-8').write(html)
# Bump the offline cache whenever any shipped file changes, so installed apps pick up the update.
h = hashlib.sha256(html.encode())
for f in ['manifest.webmanifest'] + sorted(glob.glob(os.path.join(root, 'icons', '*.png'))):
    h.update(open(os.path.join(root, f), 'rb').read())
sw = os.path.join(root, 'sw.js')
s = open(sw, encoding='utf-8').read()
s = re.sub(r"const VERSION = '[^']*';", f"const VERSION = '{h.hexdigest()[:12]}';", s)
open(sw, 'w', encoding='utf-8').write(s)
print('index.html', len(html), 'bytes; sw version', h.hexdigest()[:12])
