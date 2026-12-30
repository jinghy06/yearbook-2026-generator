from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1] / "artifacts" / "story-audit"
for name, thumb, columns in [("desktop", (470, 316), 2), ("mobile", (195, 422), 5)]:
    files = sorted(root.glob(f"{name}-*.png"))
    rows = (len(files) + columns - 1) // columns
    sheet = Image.new("RGB", (thumb[0] * columns, (thumb[1] + 28) * rows), "#dce9df")
    draw = ImageDraw.Draw(sheet)
    for index, file in enumerate(files):
        image = Image.open(file).convert("RGB")
        image.thumbnail(thumb)
        x = (index % columns) * thumb[0]
        y = (index // columns) * (thumb[1] + 28)
        sheet.paste(image, (x + (thumb[0] - image.width) // 2, y))
        draw.text((x + 8, y + thumb[1] + 6), file.stem, fill="#17264a")
    sheet.save(root / f"contact-{name}.png")
