"""Dibuja los iconos PNG a partir de las mismas medidas de iconos/icono.svg (requiere Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw

FONDO, FAROL = "#12242a", "#ffc970"
CARPETA = Path(__file__).resolve().parent.parent / "iconos"


def dibujar(lado, adaptable):
    e = 4  # se dibuja grande y se reduce para suavizar los bordes
    t = 512 * e
    img = Image.new("RGBA", (t, t), FONDO if adaptable else (0, 0, 0, 0))
    if not adaptable:
        ImageDraw.Draw(img).rounded_rectangle((0, 0, t - 1, t - 1), 112 * e, fill=FONDO)
    escala = 0.8 if adaptable else 1  # Android puede recortar el borde
    for x, y, giro in ((196, 330, -14), (318, 196, 12)):
        capa = Image.new("RGBA", (t, t), (0, 0, 0, 0))
        d = ImageDraw.Draw(capa)
        cx, cy = (256 + (x - 256) * escala) * e, (256 + (y - 256) * escala) * e
        for rx, ry, dy in ((42, 62, -28), (29, 31, 77)):
            r = [v * escala * e for v in (rx, ry, dy)]
            d.ellipse((cx - r[0], cy + r[2] - r[1], cx + r[0], cy + r[2] + r[1]), fill=FAROL)
        img.alpha_composite(capa.rotate(-giro, Image.BICUBIC, center=(cx, cy)))
    return img.resize((lado, lado), Image.LANCZOS)


dibujar(192, False).save(CARPETA / "icono-192.png")
dibujar(512, False).save(CARPETA / "icono-512.png")
dibujar(512, True).save(CARPETA / "icono-adaptable-512.png")
