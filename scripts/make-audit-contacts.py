from pathlib import Path
from PIL import Image, ImageDraw

root = Path('artifacts/audit')
for device, thumb, cols in [('desktop', (480, 300), 3), ('mobile', (234, 506), 4)]:
    files = sorted((root / device).glob('*.png'))
    rows = (len(files) + cols - 1) // cols
    sheet = Image.new('RGB', (thumb[0] * cols, (thumb[1] + 30) * rows), '#17264a')
    draw = ImageDraw.Draw(sheet)
    for i, file in enumerate(files):
        image = Image.open(file).convert('RGB')
        image.thumbnail(thumb)
        x = (i % cols) * thumb[0]
        y = (i // cols) * (thumb[1] + 30)
        sheet.paste(image, (x + (thumb[0] - image.width) // 2, y))
        draw.text((x + 8, y + thumb[1] + 7), file.stem, fill='#fffaf0')
    sheet.save(root / f'{device}-contact.png')
