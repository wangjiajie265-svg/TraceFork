"""Generate reproducible black-on-white challenge fixtures with Matplotlib."""
import argparse
import math
from pathlib import Path
import json
import matplotlib as mpl
from matplotlib.figure import Figure
from matplotlib.backends.backend_agg import FigureCanvasAgg


def generate(out):
    out.mkdir(exist_ok=True, parents=True)
    mpl.rcParams['path.simplify'] = False
    truth = []
    for idx in range(12):
        w = [560, 930, 1216][idx % 3]
        h = 320
        fig = Figure(figsize=(w / 100, h / 100), dpi=100)
        canvas = FigureCanvasAgg(fig)
        ax = fig.add_axes([0, 0, 1, 1])
        ax.axis("off")
        ax.set(xlim=(-0.5, w - 0.5), ylim=(h - 0.5, -0.5))
        curves = [[], []]
        for x in range(w):
            t = x / (w - 1)
            z = t * 2 * math.pi
            middle = 157 + 39 * math.sin(1.7*z + idx/3)
            separation = (65 + idx) * math.cos((2+idx // 3)*z + 0.03 * idx) + 8 * math.sin(7*z)
            curves[0].append(middle-separation)
            curves[1].append(middle+separation)
        for values in curves:
            ax.plot(range(w), values, color="black", lw=1.8+(idx % 4)*0.5)
        png = f"signal-{idx:02d}.png"
        canvas.print_png(out / png)
        truth.append(dict(name=png, curves=curves))
    (out / 'truth.json').write_text(json.dumps(truth), encoding="utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    generate(parser.parse_args().directory)
