#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import http.server, socketserver, socket, webbrowser, os, sys, qrcode
from io import StringIO

PORT = 8080
os.chdir(os.path.dirname(os.path.abspath(__file__)))

def get_local_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('8.8.8.8', 80))
        return s.getsockname()[0]
    except Exception:
        return '127.0.0.1'
    finally:
        s.close()

def print_qr(url):
    try:
        import qrcode as qr_mod
        qr = qr_mod.QRCode(border=1)
        qr.add_data(url)
        qr.make(fit=True)
        f = StringIO()
        qr.print_ascii(out=f, invert=True)
        f.seek(0)
        print(f.read())
    except ImportError:
        pass  # qrcode 모듈 없으면 QR 생략

local_ip = get_local_ip()
mobile_url = f'http://{local_ip}:{PORT}'
local_url  = f'http://localhost:{PORT}'

print()
print('=' * 52)
print('  📚  매일 영단어 앱 — 서버 시작!')
print('=' * 52)
print(f'  💻  PC 주소   : {local_url}')
print(f'  📱  모바일 주소: {mobile_url}')
print()
print('  ★ 스마트폰과 PC가 같은 와이파이에 연결되어야 합니다.')
print('  ★ 스마트폰 브라우저에서 위 모바일 주소를 입력하세요.')
print('  ★ 종료하려면 이 창에서 Ctrl+C 를 누르세요.')
print('=' * 52)
print()
print_qr(mobile_url)

webbrowser.open(local_url)

handler = http.server.SimpleHTTPRequestHandler
handler.extensions_map = {
    **handler.extensions_map,
    '.js':   'application/javascript',
    '.css':  'text/css',
    '.json': 'application/json',
    '.svg':  'image/svg+xml',
    '':      'application/octet-stream',
}

with socketserver.TCPServer(('', PORT), handler) as httpd:
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\n서버를 종료합니다.')
