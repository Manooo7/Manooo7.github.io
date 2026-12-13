"""Capture the link-preview images in public/previews/ (1200x630 JPEG, one per page).

Run the dev server first (npm run dev, port 5173), then:  python scripts/capture_previews.py
Needs Google Chrome and Pillow. Each page is shot at 2x in headless Chrome and scaled down, so text stays sharp.
Headless Chrome counts its window frame in --window-size, so the window is 18 x 96 px larger than the
1200 x 630 page and the shot is cropped back to the page.
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image

CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
BASE = 'http://localhost:5173/'
PAGES = {'home': '', 'bloch': 'bloch/', 'composer': 'composer/', 'teleport': 'teleport/',
         'dense-coding': 'dense-coding/', 'qpe': 'qpe/', 'trotter': 'trotter/', 'vqe': 'vqe/'}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'previews')


def main():
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name, path in PAGES.items():
            if len(sys.argv) > 1 and name not in sys.argv[1:]:
                continue
            shot = os.path.join(tmp, name + '.png')
            subprocess.run([CHROME, '--headless=new', '--user-data-dir=' + os.path.join(tmp, 'profile'),
                            '--hide-scrollbars', '--window-size=1218,726', '--force-device-scale-factor=2',
                            '--virtual-time-budget=6000', '--screenshot=' + shot, BASE + path],
                           check=True, capture_output=True)
            im = Image.open(shot).convert('RGB').crop((0, 0, 2400, 1260)).resize((1200, 630), Image.LANCZOS)
            out = os.path.join(OUT, name + '.jpg')
            im.save(out, quality=86, optimize=True, progressive=True)
            print(out, os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    main()
