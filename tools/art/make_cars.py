"""The cars that drive the streets (public/assets/sprites/cars.png): the parked sedans' drawings
(cars.py), with turning wheels and a view from behind.

    python3 tools/art/make_cars.py
"""
from __future__ import annotations

import os

import cars
from props import CAR_PAINT

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "assets", "sprites", "cars.png")
COLORS = ("red", "blue", "white", "silver", "green")  # rows of the sheet; CAR_COLORS in src/objects/cars.ts counts them

if __name__ == "__main__":
    cars.driving_sheet([CAR_PAINT[c] for c in COLORS]).save(OUT, optimize=True)
