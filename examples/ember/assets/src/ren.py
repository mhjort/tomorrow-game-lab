import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from _fighter import build

build(__file__, "+X")
