#!/bin/sh
# Needs Chrome and ImageMagick or Python Pillow. Run from the repository's top folder.
set -e; node tools/pictures.mjs; C=${CHROME:-google-chrome}
"$C" --headless --no-sandbox --disable-gpu --hide-scrollbars --allow-file-access-from-files --window-size=512,512 --screenshot=tools/icon.png "file://$PWD/tools/icon.html"
"$C" --headless --no-sandbox --disable-gpu --hide-scrollbars --allow-file-access-from-files --window-size=1200,630 --screenshot=tools/share.png "file://$PWD/tools/share.html"
python3 -c "
from PIL import Image
i=Image.open('tools/icon.png').convert('RGB')
for n in (180,192,512): i.resize((n,n),Image.LANCZOS).save(f'public/icon-{n}.png')
Image.open('tools/share.png').convert('RGB').save('public/share.jpg',quality=86)"
rm -f tools/icon.html tools/share.html tools/icon.png tools/share.png
