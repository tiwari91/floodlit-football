# The folds' picture from pack.py's numbers (Blender's own Python has no picture library): python3 tools/body/folds.py <out of dress.py> <assets>
import sys
import numpy as np
from PIL import Image
IN, OUT = sys.argv[1:3]
Image.fromarray((np.load(f"{IN}/folds.npy") * 255).round().astype(np.uint8)).save(f"{OUT}/body2-folds.webp", quality=88, method=6)
