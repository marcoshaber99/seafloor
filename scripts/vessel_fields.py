"""Shared category order and deterministic map offsets."""

import hashlib
import math

SHIP_TYPES = [
    "Bulk carrier",
    "Chemical tanker",
    "Combination carrier",
    "Container ship",
    "Container/ro-ro cargo ship",
    "Gas carrier",
    "General cargo ship",
    "LNG carrier",
    "Oil tanker",
    "Other ship types",
    "Other ship types (Offshore)",
    "Passenger ship",
    "Passenger ship (Cruise Passenger ship)",
    "Refrigerated cargo carrier",
    "Ro-pax ship",
    "Ro-ro ship",
    "Vehicle carrier",
]
SHIP_TYPE_TO_ID = {t: i for i, t in enumerate(SHIP_TYPES)}


def imo_jitter(imo: str, seed_extra: int = 0) -> tuple[float, float]:
    """Deterministic pseudorandom jitter from IMO string. Returns (dlat, dlng) in degrees."""
    h = hashlib.md5(f"{imo}:{seed_extra}".encode()).digest()
    # Use first 8 bytes for two floats in [0, 1)
    a = int.from_bytes(h[0:4], "little") / 0xFFFFFFFF
    b = int.from_bytes(h[4:8], "little") / 0xFFFFFFFF
    # Convert to angle + radius (uniform disk sampling)
    angle = a * 2 * math.pi
    radius = math.sqrt(b)  # sqrt for uniform area distribution
    return (radius * math.cos(angle), radius * math.sin(angle))
