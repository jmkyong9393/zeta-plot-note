"""툴바·확장 프로그램 목록에 쓸 아이콘(16, 48, 128px)을 그린다."""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
BG = (139, 92, 246, 255)
PAPER = (255, 255, 255, 255)
LINE = (139, 92, 246, 255)


def draw(size: int) -> Image.Image:
    scale = 4  # 크게 그린 뒤 줄여 가장자리를 부드럽게 한다
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, s - 1, s - 1], radius=s // 5, fill=BG)
    # 메모지
    m = s // 5
    d.rounded_rectangle([m, m, s - m, s - m], radius=s // 14, fill=PAPER)
    # 메모 줄 세 개
    for i in range(3):
        y = m + (s - 2 * m) * (i + 1) // 4
        d.rounded_rectangle([m + s // 10, y - s // 40, s - m - s // 10 - (i == 2) * s // 8, y + s // 40],
                            radius=s // 40, fill=LINE)
    return img.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for size in (16, 48, 128):
        draw(size).save(OUT / f"icon{size}.png")
    print("icons:", ", ".join(f"icon{n}.png" for n in (16, 48, 128)))
