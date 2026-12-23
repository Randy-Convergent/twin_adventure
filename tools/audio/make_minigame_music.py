"""Compose and render one looping tune for each minigame.

Everything here is original and made from the same simple synthesizers as the rest of the game's
sound (tools/audio/make_audio.py), plus a few more instruments below. Needs numpy and ffmpeg.

    python3 tools/audio/make_minigame_music.py                # writes public/assets/audio/music-<game>.mp3
    python3 tools/audio/make_minigame_music.py hoops lava     # only these games

How a tune is written: bars are separated by "|", and each bar is a list of note/beats, such as
"E5/1 G5/.5 -/.5" ("-" is a rest). Chords are one name per bar. A bar that doesn't add up stops
the script with a message. Most tunes go A, B, A: the B part has another lead instrument, and the
second A adds a little more on top, so a long game doesn't hear the same few bars over and over.

The files are mono at 64 kbps: about 8 KB a second, and half the memory of stereo once the iPad
has unpacked them.
"""
from __future__ import annotations

import sys

import numpy as np

import make_audio as base
from make_audio import SR, band_noise, bass, env, flute, freq, kick, marimba, music_box, noise_hit, pad, tone

# How long each tune loops for, in seconds (its tempo follows from this). GAME_MUSIC in
# src/services/audio-plan.ts repeats exactly this much of the file; the extra LOOP_TAIL in
# make_audio.py covers the silence an mp3 adds at its ends.
LOOPS = {"music-hoops": 53, "music-archery": 36, "music-horse-ride": 48, "music-golf": 51, "music-bird-chase": 49, "music-fishing": 46, "music-lava": 38, "music-drone": 51, "music-pancakes": 44, "music-trampoline": 30, "music-family-ride": 50, "music-snowball": 40, "music-garden": 43, "music-cat-tree": 42, "music-topgolf": 49}

# Every tune is brought to the same loudness (its average level), a little under the exploring
# music, so no game is louder than another and the sound effects stay on top.
LOUDNESS = 0.16

SHAPES = {**base.CHORD_SHAPES, "m7": (0, 3, 7, 10)}


def chord(symbol: str, octave: int) -> list[float]:
    root = symbol[: 2 if symbol[1:2] in ("#", "b") else 1]
    return [freq(f"{root}{octave}") * 2 ** (s / 12) for s in SHAPES[symbol[len(root):]]]


def bars(text: str, beats: float) -> list[list[tuple[str, float]]]:
    out = []
    for bar in text.split("|"):
        notes = [(n, float(b)) for n, b in (item.split("/") for item in bar.split())]
        total = sum(b for _, b in notes)
        if abs(total - beats) > 1e-6:
            raise ValueError(f"this bar has {total} beats, not {beats}: {bar.strip()}")
        out.append(notes)
    return out


def up(melody: list[list[tuple[str, float]]], octaves: int = 1) -> list[list[tuple[str, float]]]:
    return [[(n if n == "-" else n[:-1] + str(int(n[-1]) + octaves), b) for n, b in bar] for bar in melody]


# ---------------------------------------------------------------------------------- more instruments
def pluck(f: float, dur: float) -> np.ndarray:
    """A guitar, lute or ukulele string: many harmonics, and the high ones die away first."""
    n = int((dur + 0.5) * SR)
    t = np.arange(n) / SR
    sig = sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (1.6 + 1.5 * k)) / k ** 1.2 for k in range(1, 9) if f * k < 9000)
    return sig * env(n, 0.003, 10, 1, 0.08)


def reed(f: float, dur: float) -> np.ndarray:
    """A round clarinet: mostly odd harmonics."""
    sig = tone(f, dur + 0.08, [(1, 1.0), (2, 0.06), (3, 0.34), (5, 0.12), (7, 0.04)], vibrato=0.006)
    return sig * env(len(sig), 0.025, 0.8, 0.65, 0.07)


def vibes(f: float, dur: float) -> np.ndarray:
    """A vibraphone: a soft metal bar that swells and fades as it rings."""
    n = int((dur + 0.9) * SR)
    t = np.arange(n) / SR
    sig = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.8) + 0.18 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t / 0.12)
    return sig * (1 + 0.18 * np.sin(2 * np.pi * 4.5 * t)) * env(n, 0.004, 10, 1, 0.1)


def whistle(f: float, dur: float) -> np.ndarray:
    """Someone whistling: nearly a pure tone that slides up into each note."""
    n = int((dur + 0.08) * SR)
    t = np.arange(n) / SR
    bend = f * (1 - 0.05 * np.exp(-t / 0.03)) * (1 + 0.006 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.3))
    phase = 2 * np.pi * np.cumsum(bend) / SR
    return (np.sin(phase) + 0.05 * np.sin(2 * phase)) * env(n, 0.03, 1.2, 0.7, 0.08)


def block(f: float) -> np.ndarray:
    """A wood block (or half a coconut shell, for a horse's hoof)."""
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.52 * t)) * np.exp(-t / 0.018) * np.minimum(1, t / 0.001)


def tom(f: float) -> np.ndarray:
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * np.cumsum(f * (1 + 0.5 * np.exp(-t / 0.03))) / SR) * np.exp(-t / 0.1) * np.minimum(1, t / 0.002)


def clap() -> np.ndarray:
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    hands = sum(np.where(t >= d, np.exp(-np.maximum(0, t - d) / (0.006 if d < 0.02 else 0.03)), 0) for d in (0, 0.011, 0.022))
    return band_noise(0.12, 900, 3500) * hands


def shaker(decay: float = 0.025) -> np.ndarray:
    return noise_hit(0.08, decay, 4)


def sleigh_bells() -> np.ndarray:
    """One shake of a strap of little bells: a handful of high notes that don't quite agree."""
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    ring = sum(np.sin(2 * np.pi * f * t + k) for k, f in enumerate((4210, 4730, 5390, 6120, 7050))) / 5
    return ring * np.exp(-t / 0.045) * np.minimum(1, t / 0.002)


# ---------------------------------------------------------------------------------- the loop
class Loop:
    """A tune drawn on a circle: a note or an echo that rings past the end carries on at the start,
    so the loop has no seam. Times are in beats. `swing` moves every off-beat eighth note later."""

    def __init__(self, name: str, chords: str, per_bar: int, swing: float = 0.0):
        self.seconds = LOOPS[name]
        self.chords = chords.split()
        self.per_bar = per_bar
        self.beat = self.seconds / (len(self.chords) * per_bar)
        self.swing = swing
        self.buf = np.zeros(int(self.seconds * SR))

    def add(self, at: float, sig: np.ndarray, gain: float) -> None:
        whole, part = divmod(at, 1)
        if abs(part - 0.5) < 1e-6:
            part += self.swing
        start = int((whole + part) * self.beat * SR)
        np.add.at(self.buf, (start + np.arange(len(sig))) % len(self.buf), sig * gain)

    def melody(self, first_bar: int, text, inst, gain: float) -> None:
        at = first_bar * self.per_bar
        for bar in bars(text, self.per_bar) if isinstance(text, str) else text:
            for k, (name, beats) in enumerate(bar):
                if name != "-":  # the first note of a bar leans a little; the rest vary slightly, like a player would
                    touch = 1.08 if k == 0 else base.RNG.uniform(0.88, 1.0)
                    self.add(at, inst(freq(name), beats * self.beat * 0.92), gain * touch)
                at += beats

    def each_bar(self):
        """(bar number, the beat it starts on, its chord)"""
        return ((i, i * self.per_bar, sym) for i, sym in enumerate(self.chords))

    def done(self, echo: float = 1.3, wet: float = 0.2) -> np.ndarray:
        n = int(echo * SR)
        ir = base.RNG.standard_normal(n) * np.exp(-np.arange(n) / SR / (echo / 5))
        ir = np.convolve(ir, np.ones(8) / 8, mode="same")
        ir /= np.sqrt(np.sum(ir**2))
        size = len(self.buf)  # exactly one loop long, so the echo wraps around too
        x = self.buf + wet * np.fft.irfft(np.fft.rfft(self.buf) * np.fft.rfft(ir, size), size)
        x = x / np.sqrt(np.mean(x**2)) * LOUDNESS
        x = np.where(np.abs(x) > 0.6, np.sign(x) * (0.6 + 0.35 * np.tanh((np.abs(x) - 0.6) / 0.35)), x)  # round off the tallest peaks
        return np.concatenate([x, x[: int(base.LOOP_TAIL * SR)]])[:, None]


# ---------------------------------------------------------------------------------- the tunes
def hoops() -> np.ndarray:
    """"Playground Groove": strutting street-court funk with claps (A minor, about 109 BPM)."""
    s = Loop("music-hoops", "Am Am D D Am Am F G  F G Em Am F G E7 E7  Am Am D D Am Am F G", 4, swing=0.06)
    a = """A4/.5 C5/.5 D5/.5 E5/1 D5/.5 C5/.5 A4/.5 | -/1 E5/.5 G5/.5 E5/1 D5/.5 C5/.5
         | D5/.5 F#5/.5 A5/1 F#5/.5 D5/.5 C5/.5 A4/.5 | D5/1.5 C5/.5 A4/1 -/1
         | A4/.5 C5/.5 D5/.5 E5/1 G5/.5 E5/.5 D5/.5 | A5/1 G5/.5 E5/.5 D5/.5 C5/.5 A4/1
         | C5/.5 A4/.5 C5/.5 F5/1 E5/.5 D5/.5 C5/.5 | D5/1 B4/.5 D5/.5 G5/1 -/1"""
    b = """A5/1.5 G5/.5 F5/1 C5/1 | B4/.5 D5/.5 G5/1 F5/.5 D5/.5 B4/1 | E5/1.5 D5/.5 B4/1 G4/1 | A4/.5 C5/.5 E5/1 -/2
         | A5/1 C6/.5 A5/.5 G5/.5 F5/.5 C5/1 | D5/.5 G5/.5 B5/1 A5/.5 G5/.5 D5/1
         | E5/1 G#5/1 B5/1 G#5/1 | D5/.5 E5/.5 G#4/1 B4/1 -/1"""
    s.melody(0, a, reed, 0.20)
    s.melody(8, b, vibes, 0.30)
    s.melody(16, a, reed, 0.20)
    s.melody(16, a, marimba, 0.16)
    for i, at, sym in s.each_bar():
        root, fifth = chord(sym, 2)[0], chord(sym, 2)[2]
        for b_, f, g in ((0, root, 1), (0.75, root, .7), (1.5, root * 2, .8), (2.5, fifth, .8), (3.25, root, .6), (3.5, fifth, .7)):
            s.add(at + b_, bass(f, 0.4 * s.beat), 0.34 * g)
            s.add(at + b_, pluck(f * 2, 0.2 * s.beat), 0.07 * g)  # so the bass line is heard on small speakers
        for b_ in (1.5, 3.5) if i % 2 else (1.5, 2.75):  # chopped guitar chords
            for f in chord(sym, 4)[:3]:
                s.add(at + b_, pluck(f, 0.05), 0.05)
        for b_ in (1, 3):
            s.add(at + b_, clap(), 0.20)
        for b_ in (0, 1.75, 2.5):
            s.add(at + b_, kick(), 0.32)
        for k in range(8):
            s.add(at + k / 2, shaker(), 0.05 if k % 2 else 0.03)
    return s.done(0.9, 0.14)


def archery() -> np.ndarray:
    """"Merry Archers": a storybook-forest dance for lute and flute (D, six quick beats to a bar)."""
    s = Loop("music-archery", "D D C G D D C D  Am C G D Am C G A  D D C G D D C D", 6)
    a = """D5/2 F#5/1 A5/2 F#5/1 | D5/1 E5/1 F#5/1 D5/3 | E5/2 G5/1 E5/2 C5/1 | D5/2 B4/1 G4/3
         | D5/2 F#5/1 A5/2 B5/1 | A5/1 G5/1 F#5/1 D5/3 | C5/1 D5/1 E5/1 G5/2 E5/1 | D5/5 -/1"""
    b = """A5/3 E5/2 C5/1 | G5/2 E5/1 C5/3 | B4/2 D5/1 G5/2 F#5/1 | F#5/2 D5/1 A4/3
         | C5/1 D5/1 E5/1 A5/3 | G5/1 F#5/1 E5/1 C5/2 E5/1 | D5/2 B4/1 D5/2 G5/1 | E5/3 C#5/2 -/1"""
    s.melody(0, a, pluck, 0.24)
    s.melody(8, b, flute, 0.20)
    s.melody(16, a, flute, 0.15)
    s.melody(16, a, pluck, 0.13)
    for i, at, sym in s.each_bar():
        low, mid = chord(sym, 3), chord(sym, 4)
        for k, f in enumerate((low[0], low[2], mid[0], mid[1], mid[0], low[2])):
            s.add(at + k, pluck(f, s.beat), 0.12 if k % 3 == 0 else 0.08)
        s.add(at, bass(chord(sym, 2)[0], 5 * s.beat), 0.20)
        s.add(at, tom(95), 0.26)  # a hand drum
        s.add(at + 3, tom(120), 0.16)
        s.add(at + 5, tom(150), 0.09)
        if i >= 8:
            s.add(at + 3, shaker(0.04), 0.06)  # tambourine
    return s.done(1.5, 0.24)


def horse_ride() -> np.ndarray:
    """"Clip-Clop Trail": an easy western ride, with hooves (G major, 120 BPM)."""
    s = Loop("music-horse-ride", "G G C G G Em D D  C C G G A7 A7 D D  G G C G C D G G", 4, swing=0.12)
    a1 = "D5/1 B4/.5 D5/.5 G5/1 D5/1 | E5/.5 D5/.5 B4/1 D5/2 | E5/1 C5/.5 E5/.5 G5/1 E5/1 | D5/3 -/1"
    a2 = " | D5/1 B4/.5 D5/.5 G5/1 A5/1 | B5/1 G5/.5 E5/.5 G5/2 | A5/1 F#5/.5 A5/.5 F#5/1 E5/1 | D5/3 -/1"
    a3 = " | E5/1 G5/.5 E5/.5 C5/1 E5/1 | D5/1 F#5/.5 A5/.5 C6/1 A5/1 | B5/1 G5/.5 D5/.5 B4/1 D5/1 | G5/2 -/1 D5/1"
    b = """E5/.5 G5/.5 E5/.5 C5/.5 E5/1 G5/1 | A5/1 G5/1 E5/2 | D5/.5 G5/.5 D5/.5 B4/.5 D5/1 G5/1 | B5/1 A5/.5 G5/.5 D5/2
         | C#5/.5 E5/.5 A5/1 G5/.5 E5/.5 C#5/1 | E5/1 A5/1 G5/1 E5/1 | F#5/.5 A5/.5 F#5/.5 D5/.5 A4/1 D5/1 | F#5/1 E5/1 D5/1 C5/1"""
    s.melody(0, a1 + a2, whistle, 0.22)
    s.melody(8, b, pluck, 0.30)
    s.melody(16, a1 + a3, whistle, 0.20)
    s.melody(16, a1 + a3, pluck, 0.14)
    for i, at, sym in s.each_bar():
        root, fifth = chord(sym, 2)[0], chord(sym, 2)[2]
        s.add(at, bass(root, 0.8 * s.beat), 0.34)
        s.add(at + 2, bass(fifth, 0.8 * s.beat), 0.28)
        for k in (1, 3):  # boom-chick guitar
            for f in chord(sym, 3)[:3]:
                s.add(at + k, pluck(f * (2 if f < 190 else 1), 0.25 * s.beat), 0.09)
        for k in range(4):  # clip-clop
            s.add(at + k, block(720), 0.13)
            s.add(at + k + 0.5, block(540), 0.10)
    return s.done(1.0, 0.16)


def golf() -> np.ndarray:
    """"Sunday on the Green": a relaxed bossa nova, nobody in a hurry (F major, about 113 BPM)."""
    s = Loop("music-golf", "Fmaj7 Fmaj7 Gm7 C7 Fmaj7 Dm7 Gm7 C7  Bbmaj7 C7 Am7 Dm7 Bbmaj7 Am7 Gm7 C7  Fmaj7 Fmaj7 Gm7 C7 Fmaj7 Dm7 Gm7 C7", 4)
    a = """A4/1 C5/.5 E5/1 D5/.5 C5/1 | A4/2 -/.5 C5/.5 A4/1 | Bb4/1 D5/.5 F5/1 E5/.5 D5/1 | C5/.5 D5/.5 E5/2 -/1
         | F5/1 E5/.5 C5/1 A4/.5 C5/1 | D5/1.5 C5/.5 A4/2 | Bb4/.5 C5/.5 D5/.5 F5/1 D5/.5 Bb4/1 | C5/1.5 Bb4/.5 G4/1 -/1"""
    b = """D5/1 F5/.5 A5/1 G5/.5 F5/1 | E5/1.5 G5/.5 Bb5/1 G5/1 | A5/2 G5/.5 E5/.5 C5/1 | D5/.5 F5/.5 A5/1 F5/2
         | F5/1 D5/.5 F5/1 A5/.5 F5/1 | E5/1.5 C5/.5 A4/2 | D5/.5 F5/.5 Bb5/1 A5/.5 G5/.5 F5/1 | E5/1 D5/.5 C5/.5 Bb4/1 C5/1"""
    s.melody(0, a, vibes, 0.22)
    s.melody(8, b, flute, 0.19)
    s.melody(16, a, vibes, 0.20)
    s.melody(16, up(bars(a, 4)), music_box, 0.04)
    for i, at, sym in s.each_bar():
        root, fifth = chord(sym, 2)[0], chord(sym, 2)[2]
        for b_, f in ((0, root), (1.5, fifth), (2, fifth), (3.5, root)):
            s.add(at + b_, bass(f, 0.45 * s.beat if b_ % 1 else 1.2 * s.beat), 0.27 if b_ != 3.5 else 0.18)
        for b_ in (0, 1, 2.5) if i % 2 == 0 else (0.5, 1.5, 3):  # the bossa guitar
            for f in chord(sym, 3)[1:]:
                s.add(at + b_, pluck(f * (2 if f < 190 else 1), 0.4 * s.beat), 0.06)
        for b_ in (0, 1.5, 3) if i % 2 == 0 else (1, 2.5):  # a stick on the rim
            s.add(at + b_, block(1100), 0.05)
        for k in range(8):
            s.add(at + k / 2, shaker(0.03), 0.035 if k % 2 == 0 else 0.022)
    return s.done(1.3, 0.2)


def bird_chase() -> np.ndarray:
    """"Cubby's Flying Dream": a floating lullaby waltz among the clouds (C major, about 88 BPM)."""
    s = Loop("music-bird-chase", "Fmaj7 Fmaj7 Cmaj7 Cmaj7 Dm7 Dm7 Cmaj7 Cmaj7  Am7 Am7 Em7 Em7 Fmaj7 Fmaj7 G G  Fmaj7 Fmaj7 Cmaj7 Cmaj7 Dm7 Dm7 Cmaj7 Cmaj7", 3)
    a = "A5/2 G5/1 | E5/3 | G5/2 E5/1 | B4/3 | C5/1 D5/1 F5/1 | A5/2 F5/1 | E5/3 | -/1 G5/1 B5/1"
    b = "C6/2 B5/1 | A5/1 E5/2 | B5/2 A5/1 | G5/1 D5/2 | A5/1 G5/1 F5/1 | C5/1 E5/1 F5/1 | D5/3 | -/1 B4/1 D5/1"
    under = "C5/2 C5/1 | A4/3 | E5/2 B4/1 | G4/3 | A4/1 A4/1 D5/1 | F5/2 D5/1 | B4/3 | -/1 E5/1 G5/1"
    s.melody(0, a, flute, 0.24)
    s.melody(8, b, vibes, 0.32)
    s.melody(16, a, flute, 0.22)
    s.melody(16, under, vibes, 0.16)
    for i, at, sym in s.each_bar():
        tones = chord(sym, 4) if len(chord(sym, 4)) == 4 else [*chord(sym, 4), chord(sym, 5)[0]]
        s.add(at, pad(chord(sym, 3), 3 * s.beat), 0.30)
        order = (0, 1, 2, 3, 2, 1) if i % 2 == 0 else (1, 2, 3, 2, 3, 1)
        for k, n in enumerate(order):  # a harp drifting up and down
            s.add(at + k / 2, music_box(tones[n], 0.5 * s.beat), 0.075)
        s.add(at, bass(chord(sym, 2)[0], 2.6 * s.beat), 0.20)
        if i % 4 == 3:  # a twinkle of stars
            for k, f in enumerate((tones[0], tones[1], tones[2])):
                s.add(at + 1.5 + k * 0.25, music_box(f * 4, 0.2), 0.018)
    return s.done(2.4, 0.38)


def fishing() -> np.ndarray:
    """"Lazy Creek": a slow, swinging ukulele with someone whistling (C major, about 83 BPM)."""
    s = Loop("music-fishing", "C C F C Am D7 G7 G7  F Fm C A7 D7 G7 C C", 4, swing=0.14)
    a = """E5/1.5 G5/.5 E5/1 C5/1 | D5/.5 E5/.5 C5/1 G4/2 | A4/1 C5/.5 D5/.5 F5/1 D5/1 | E5/3 -/1
         | E5/1 A5/1.5 G5/.5 E5/1 | F#5/1 D5/1 C5/.5 D5/.5 F#5/1 | G5/2 F5/.5 D5/.5 B4/1 | D5/3 -/1"""
    b = """C5/.5 F5/.5 A5/2 G5/.5 F5/.5 | Ab5/1.5 F5/.5 C5/2 | G5/1 E5/.5 C5/.5 E5/2 | C#5/1 E5/.5 G5/.5 A5/2
         | A5/1 F#5/.5 D5/.5 C5/1 D5/1 | B4/1 D5/.5 F5/.5 E5/.5 D5/.5 B4/1 | C5/1 E5/.5 G5/.5 E5/1 C5/1 | C5/2 -/2"""
    s.melody(0, a, whistle, 0.24)
    s.melody(8, b, reed, 0.20)
    for i, at, sym in s.each_bar():
        root, fifth = chord(sym, 2)[0], chord(sym, 2)[2]
        s.add(at, bass(root, 1.6 * s.beat), 0.32)
        s.add(at + 2, bass(fifth, 1.4 * s.beat), 0.26)
        strings = [f * (2 if f < 300 else 1) for f in chord(sym, 4)]
        for b_, g in ((0, .6), (1, 1), (1.5, .5), (2, .6), (3, 1), (3.5, .5)):  # strum: the strings one after another
            for k, f in enumerate(sorted(strings, reverse=b_ % 1 != 0)):
                s.add(at + b_ + k * 0.018, pluck(f, 0.3 * s.beat), 0.085 * g)
        for b_ in (1, 3):
            s.add(at + b_, shaker(0.05), 0.045)
        if i % 4 == 3:  # a frog down in the reeds
            s.add(at + 2.5, block(330), 0.10)
            s.add(at + 2.75, block(390), 0.10)
    return s.done(1.2, 0.18)


def lava() -> np.ndarray:
    """"Hot Feet": quick, tippy-toe trouble, more silly than scary (E minor, about 152 BPM)."""
    s = Loop("music-lava", "Em Em C D Em Em C B7  G D Em Em C G B7 B7  Em Em C D Em Em C B7", 4)
    a = """E5/.5 -/.5 E5/.5 G5/.5 B5/1 G5/1 | E5/.5 F#5/.5 G5/.5 F#5/.5 E5/1 B4/1 | C5/.5 -/.5 C5/.5 E5/.5 G5/1 E5/1 | D5/.5 E5/.5 F#5/.5 A5/.5 F#5/1 D5/1
         | E5/.5 -/.5 E5/.5 G5/.5 B5/1 G5/1 | B5/.5 A5/.5 G5/.5 F#5/.5 G5/1 E5/1 | E5/.5 G5/.5 C6/1 B5/.5 G5/.5 E5/1 | D#5/.5 F#5/.5 B5/1 A5/.5 F#5/.5 D#5/1"""
    b = """D5/1.5 B4/.5 D5/1 G5/1 | F#5/2 D5/1 A4/1 | G5/1.5 F#5/.5 E5/1 B4/1 | E5/3 -/1
         | E5/1.5 D5/.5 C5/1 E5/1 | D5/1 G5/1 B5/2 | A5/1 F#5/1 D#5/1 F#5/1 | B5/.5 A5/.5 F#5/.5 D#5/.5 B4/1 -/1"""
    s.melody(0, a, marimba, 0.26)
    s.melody(8, b, reed, 0.18)
    s.melody(16, a, marimba, 0.24)
    s.melody(16, up(bars(a, 4), -1), reed, 0.08)
    for i, at, sym in s.each_bar():
        root, fifth = chord(sym, 2)[0], chord(sym, 2)[2]
        for k in range(8):  # feet that can't keep still
            f = root if k % 4 != 3 else fifth
            s.add(at + k / 2, bass(f, 0.3 * s.beat), 0.26 if k % 2 == 0 else 0.18)
            s.add(at + k / 2, pluck(f * 2, 0.15 * s.beat), 0.06)
            s.add(at + k / 2, shaker(0.018), 0.045 if k % 2 else 0.03)
        for k in (1, 3):
            for f in chord(sym, 4)[:3]:
                s.add(at + k, pluck(f, 0.1), 0.05)
            s.add(at + k, clap(), 0.09)
        s.add(at, kick(), 0.30)
        s.add(at + 2, kick(), 0.26)
        if i % 4 == 3:  # a tumble of drums into the next line
            for k, f in enumerate((190, 160, 130, 105)):
                s.add(at + 2 + k / 2, tom(f), 0.24)
    return s.done(0.8, 0.13)


def drone() -> np.ndarray:
    """"Over the Rooftops": wide, sunny and soaring (D major, about 113 BPM)."""
    s = Loop("music-drone", "D D A A Bm Bm G G  G A F#m Bm G A D A  D D A A Bm Bm G A", 4)
    a = """D5/1 A5/2 F#5/1 | E5/1 F#5/2 D5/1 | E5/1 A5/2 C#5/1 | E5/3 -/1
         | D5/1 B5/2 A5/1 | F#5/2 D5/1 B4/1 | B4/1 D5/1 G5/1.5 F#5/.5 | """
    b = """B5/2 A5/1 G5/1 | A5/2 E5/1 C#5/1 | C#5/1 F#5/1 A5/2 | F#5/2 D5/2
         | G5/1 B5/1 D6/2 | C#6/1.5 B5/.5 A5/1 E5/1 | F#5/3 -/1 | E5/1 C#5/1 A4/2"""
    s.melody(0, a + "D5/3 -/1", flute, 0.26)
    s.melody(8, b, vibes, 0.32)
    s.melody(8, b, flute, 0.12)
    s.melody(16, a + "E5/2 C#5/1 -/1", flute, 0.24)
    s.melody(16, a + "E5/2 C#5/1 -/1", music_box, 0.12)
    for i, at, sym in s.each_bar():
        low, mid = chord(sym, 3), chord(sym, 4)
        s.add(at, pad([*low, mid[0]], 4 * s.beat), 0.24)
        for k, f in enumerate((low[0], low[2], mid[0], mid[1], mid[2], mid[1], mid[0], low[2])):
            s.add(at + k / 2, pluck(f, 0.4 * s.beat), 0.085)
        s.add(at, bass(chord(sym, 2)[0], 2.5 * s.beat), 0.28)
        s.add(at + 3, bass(chord(sym, 2)[0], 0.8 * s.beat), 0.20)
        for k in range(4):
            s.add(at + k, kick(), 0.18 if k % 2 == 0 else 0.09)
            s.add(at + k + 0.5, shaker(0.03), 0.045)  # the propellers
    return s.done(1.9, 0.28)


def pancakes() -> np.ndarray:
    """"Flip and Stack": a cheerful kitchen ragtime, oom-pah (C major, about 131 BPM)."""
    s = Loop("music-pancakes", "C C F C D7 G7 C G7  Am E7 Am Am D7 D7 G7 G7  C C F C D7 G7 C G7", 4, swing=0.05)
    a = """E5/.5 G5/.5 C6/1 A5/.5 G5/1 E5/.5 | E5/.5 D5/.5 C5/.5 E5/1 G5/.5 -/1 | F5/.5 A5/.5 C6/1 A5/.5 F5/1 A5/.5 | G5/1.5 E5/.5 C5/1 -/1
         | D5/.5 F#5/.5 A5/1 F#5/.5 D5/1 F#5/.5 | G5/.5 F5/.5 D5/.5 B4/1 D5/.5 G4/1 | """
    b = """A4/.5 C5/.5 E5/1 D5/.5 C5/.5 A4/1 | G#4/.5 B4/.5 E5/1 D5/.5 B4/.5 G#4/1 | A4/.5 C5/.5 E5/.5 A5/1 G5/.5 E5/1 | C5/2 -/1 E5/1
         | F#5/1 A5/.5 F#5/.5 D5/1 C5/1 | D5/.5 E5/.5 F#5/.5 A5/1 F#5/.5 D5/1 | G5/1 F5/.5 D5/.5 B4/1 D5/1 | G5/.5 F#5/.5 G5/.5 A5/.5 B5/1 -/1"""
    s.melody(0, a + "C5/.5 E5/.5 G5/.5 C6/1 G5/.5 E5/1 | D5/1 G5/1 B4/1 -/1", marimba, 0.22)
    s.melody(8, b, reed, 0.16)
    end = "C5/.5 E5/.5 G5/.5 E5/.5 C6/1 -/1 | G5/.5 F5/.5 D5/.5 F5/.5 B4/1 D5/1"
    s.melody(16, a + end, marimba, 0.19)
    s.melody(16, a + end, music_box, 0.07)
    for i, at, sym in s.each_bar():
        root, fifth = chord(sym, 2)[0], chord(sym, 2)[2]
        for k, f in ((0, root), (2, fifth)):  # oom...
            s.add(at + k, bass(f, 0.6 * s.beat), 0.34)
            s.add(at + k, kick(), 0.16)
        for k in (1, 3):  # ...pah
            for f in chord(sym, 4)[:4]:
                s.add(at + k, pluck(f, 0.12), 0.055)
            s.add(at + k, shaker(0.02), 0.05)
        if i % 2 == 1:  # a wooden spoon on the bowl
            for k, g in ((2.5, .07), (3, .10), (3.5, .07)):
                s.add(at + k, block(900), g)
    return s.done(0.9, 0.15)


def trampoline() -> np.ndarray:
    """"Bounce!": big leaps up and down, like the twins (G major, 128 BPM)."""
    s = Loop("music-trampoline", "G C G D Em C D D  G C G D C D G G", 4)
    a = "G4/.5 G5/1 D5/.5 B4/.5 D5/1 -/.5 | C5/.5 C6/1 G5/.5 E5/.5 G5/1 -/.5 | B4/.5 B5/1 G5/.5 D5/.5 G5/1 -/.5 | A5/.5 F#5/.5 D5/.5 F#5/.5 A4/1 -/1 | "
    s.melody(0, a + "E5/.5 B5/1 G5/.5 E5/.5 G5/1 -/.5 | E5/.5 C6/1 G5/.5 E5/1 C5/1 | D5/.5 F#5/.5 A5/1 F#5/.5 A5/.5 D6/1 | C6/.5 A5/.5 F#5/.5 D5/.5 A4/1 -/1", vibes, 0.21)
    second = a + "E5/1 G5/.5 E5/.5 C5/1 E5/1 | F#5/1 A5/.5 F#5/.5 D5/1 F#5/1 | G5/.5 B5/.5 D6/1 B5/.5 G5/.5 D5/1 | G5/1 G4/1 -/2"
    s.melody(8, second, reed, 0.12)
    s.melody(8, second, marimba, 0.15)
    for i, at, sym in s.each_bar():
        root = chord(sym, 2)[0]
        for k in range(4):  # the bass bounces an octave: down, up, down, up
            s.add(at + k, bass(root, 0.35 * s.beat), 0.32)
            s.add(at + k + 0.5, bass(root * 2, 0.3 * s.beat), 0.22)
            s.add(at + k + 0.5, shaker(0.03), 0.06)
            s.add(at + k, kick(), 0.26 if k % 2 == 0 else 0.14)
        for k in (1, 3):
            s.add(at + k, clap(), 0.12)
        for k in (0.5, 2.5):
            for f in chord(sym, 4)[:3]:
                s.add(at + k, pluck(f, 0.12), 0.06)
    return s.done(0.9, 0.15)


def family_ride() -> np.ndarray:
    """"Two by Two": pedaling along in the breeze, with a bicycle bell (C major, about 115 BPM)."""
    s = Loop("music-family-ride", "C G Am F C G F G  F G C Am F G C G  C G Am F C G F G", 4, swing=0.1)
    a = """G4/.5 C5/.5 E5/1 D5/.5 C5/.5 E5/1 | D5/1 B4/1 G4/1 B4/1 | C5/.5 D5/.5 E5/1 A5/1 G5/1 | F5/.5 E5/.5 F5/.5 A5/.5 C5/2
         | E5/1 G5/1 E5/.5 D5/.5 C5/1 | D5/.5 E5/.5 D5/.5 B4/.5 G4/2 | A4/.5 C5/.5 F5/1 E5/.5 D5/.5 C5/1 | D5/3 -/1"""
    b = """A5/1.5 G5/.5 F5/1 A5/1 | G5/1 D5/1 B4/1 D5/1 | E5/1.5 D5/.5 C5/1 E5/1 | A5/2 E5/2
         | F5/.5 G5/.5 A5/1 C6/1 A5/1 | B5/1 G5/1 D5/2 | E5/.5 G5/.5 E5/.5 C5/.5 G4/1 C5/1 | D5/2 -/2"""
    s.melody(0, a, whistle, 0.24)
    s.melody(8, b, reed, 0.20)
    s.melody(16, a, whistle, 0.20)
    s.melody(16, a, vibes, 0.18)
    for i, at, sym in s.each_bar():
        root, fifth = chord(sym, 2)[0], chord(sym, 2)[2]
        for k, f in enumerate((root, fifth, root * 2, fifth)):  # round and round, like pedals
            s.add(at + k, bass(f, 0.6 * s.beat), 0.28 if k % 2 == 0 else 0.20)
        for k in range(8):
            if k % 2 or k == 4:
                for f in chord(sym, 4)[:3]:
                    s.add(at + k / 2, pluck(f, 0.15 * s.beat), 0.05)
            s.add(at + k / 2, shaker(0.022), 0.04 if k % 2 else 0.028)
        s.add(at, kick(), 0.22)
        s.add(at + 2, kick(), 0.18)
        if i % 8 == 7:  # ding-ding!
            for k in (2, 2.25):
                s.add(at + k, music_box(freq("G6"), 0.1), 0.09)
                s.add(at + k, music_box(freq("D7"), 0.1), 0.05)
    return s.done(1.1, 0.17)


def snowball() -> np.ndarray:
    """"Snow Day": a bouncy romp with sleigh bells (F major, 144 BPM)."""
    s = Loop("music-snowball", "F Bb F C Dm Bb C C  Bb F Gm Dm Bb F G C  F Bb F C Dm Bb C F", 4)
    a = """F5/.5 A5/.5 C6/1 A5/.5 F5/.5 C5/1 | D5/.5 F5/.5 Bb5/1 A5/.5 G5/.5 F5/1 | A5/1 F5/.5 A5/.5 C6/1.5 A5/.5 | G5/1 E5/.5 G5/.5 C5/1 -/1
         | D5/.5 F5/.5 A5/1 D6/.5 C6/.5 A5/1 | Bb5/1 F5/.5 G5/.5 A5/.5 Bb5/.5 D5/1 | """
    b = """D6/1.5 C6/.5 Bb5/1 F5/1 | C6/1.5 A5/.5 F5/2 | Bb5/1 A5/.5 G5/.5 D5/1 G5/1 | F5/1 E5/.5 F5/.5 A5/2
         | D5/.5 F5/.5 Bb5/1 D6/1 Bb5/1 | C6/1 A5/.5 F5/.5 C5/1 F5/1 | B5/.5 A5/.5 G5/.5 F5/.5 D5/1 G5/1 | E5/.5 G5/.5 C6/1 -/2"""
    s.melody(0, a + "C5/.5 E5/.5 G5/1 Bb5/.5 A5/.5 G5/1 | E5/.5 G5/.5 C6/1 G5/1 -/1", marimba, 0.24)
    s.melody(8, b, reed, 0.16)
    second = a + "C5/.5 E5/.5 G5/.5 Bb5/.5 A5/.5 G5/.5 E5/1 | F5/1 C5/1 F5/1 -/1"
    s.melody(16, second, marimba, 0.22)
    s.melody(16, second, music_box, 0.10)
    for i, at, sym in s.each_bar():
        root, fifth = chord(sym, 2)[0], chord(sym, 2)[2]
        for k, f in ((0, root), (1.5, root), (2, fifth), (3.5, fifth)):
            s.add(at + k, bass(f, 0.4 * s.beat), 0.32 if k % 1 == 0 else 0.18)
        for k in range(8):  # jing-a-jing
            s.add(at + k / 2, sleigh_bells(), 0.10 if k % 2 == 0 else 0.055)
        for k in (1, 3):
            for f in chord(sym, 4)[:3]:
                s.add(at + k, pluck(f, 0.12), 0.055)
            s.add(at + k, clap(), 0.08)
        s.add(at, kick(), 0.28)
        s.add(at + 2, kick(), 0.24)
        if i % 8 == 7:  # a flurry of snowballs: thump, thump, thump
            for k, f in enumerate((150, 130, 110)):
                s.add(at + 3 + k / 3, tom(f), 0.22)
    return s.done(1.0, 0.16)


def garden() -> np.ndarray:
    """"Strawberry Tag": tiptoe, tiptoe, then run (G major, about 134 BPM)."""
    s = Loop("music-garden", "G G C D G Em Am D  Em Em Bm Bm C G A7 D  G G C D G Em D G", 4, swing=0.08)
    a = """G4/.5 -/.5 B4/.5 -/.5 D5/.5 B4/.5 G4/1 | G4/.5 -/.5 B4/.5 -/.5 D5/.5 E5/.5 D5/1 | E5/.5 C5/.5 G4/.5 C5/.5 E5/1 G5/1 | F#5/.5 E5/.5 D5/.5 C5/.5 A4/1 -/1
         | G4/.5 -/.5 B4/.5 -/.5 D5/.5 G5/.5 B5/1 | G5/.5 E5/.5 B4/.5 E5/.5 G5/1 E5/1 | """
    b = """E5/1.5 F#5/.5 G5/1 B5/1 | A5/.5 G5/.5 F#5/.5 G5/.5 E5/2 | D5/1.5 E5/.5 F#5/1 B5/1 | A5/.5 F#5/.5 D5/.5 F#5/.5 B4/2
         | C5/.5 E5/.5 G5/1 E5/.5 G5/.5 C6/1 | B5/.5 G5/.5 D5/1 G5/1 -/1 | A5/.5 G5/.5 E5/.5 C#5/.5 A4/1 E5/1 | F#5/.5 G5/.5 A5/.5 B5/.5 C6/1 -/1"""
    s.melody(0, a + "C5/.5 E5/.5 A5/1 G5/.5 E5/.5 C5/1 | D5/.5 F#5/.5 A5/1 D5/1 -/1", pluck, 0.24)
    s.melody(8, b, whistle, 0.12)
    second = a + "A5/.5 F#5/.5 D5/.5 F#5/.5 C6/.5 A5/.5 F#5/1 | G5/.5 D5/.5 B4/.5 D5/.5 G5/1 -/1"
    s.melody(16, second, pluck, 0.2)
    s.melody(16, second, marimba, 0.12)
    for i, at, sym in s.each_bar():
        root, fifth = chord(sym, 2)[0], chord(sym, 2)[2]
        for k, f in ((0, root), (1, fifth), (2, root), (3, fifth)):  # little running feet
            s.add(at + k, bass(f, 0.35 * s.beat), 0.30)
            s.add(at + k + 0.5, shaker(0.02), 0.07)
        for k in (1, 3):
            for f in chord(sym, 4)[:3]:
                s.add(at + k + 0.5, pluck(f, 0.1), 0.045)
        for k in (0, 1.5, 2) if i % 2 == 0 else (0, 1, 2, 2.5, 3):
            s.add(at + k, block(760 if k % 1 == 0 else 980), 0.08)
        s.add(at, kick(), 0.24)
        s.add(at + 2, kick(), 0.18)
    return s.done(1.0, 0.16)


def cat_tree() -> np.ndarray:
    """"Up, Up, Stormy!": a sneaky climb in steps that slides back down with a grin (D minor to F major, about 137 BPM)."""
    s = Loop("music-cat-tree", "Dm Dm Gm A7 Dm Bb Gm A7  F C Bb F Gm Dm E7 A7  Dm Dm Gm A7 Dm Bb A7 Dm", 4, swing=0.1)
    a = """D4/.5 F4/.5 A4/.5 -/.5 E4/.5 G4/.5 Bb4/.5 -/.5 | F4/.5 A4/.5 D5/.5 -/.5 C#5/.5 D5/.5 A4/1 | G4/.5 Bb4/.5 D5/.5 -/.5 A4/.5 C5/.5 Eb5/.5 -/.5 | E5/.5 C#5/.5 Bb4/.5 G4/.5 A4/1 -/1
         | D4/.5 F4/.5 A4/.5 -/.5 E4/.5 G4/.5 Bb4/.5 -/.5 | F5/1 D5/.5 Bb4/.5 F4/1 -/1 | """
    b = """A5/1.5 G5/.5 F5/.5 C5/.5 A4/1 | G5/1.5 F5/.5 E5/.5 C5/.5 G4/1 | F5/.5 G5/.5 F5/.5 D5/.5 Bb4/1 D5/1 | C5/.5 F5/.5 A5/.5 F5/.5 C5/2
         | Bb4/.5 D5/.5 G5/1 F5/.5 D5/.5 Bb4/1 | A4/.5 D5/.5 F5/1 E5/.5 D5/.5 A4/1 | G#4/.5 B4/.5 D5/.5 E5/.5 G#5/1 E5/1 | A5/.5 G5/.5 E5/.5 C#5/.5 A4/1 -/1"""
    s.melody(0, a + "G4/.5 Bb4/.5 D5/1 Bb4/.5 G4/.5 E4/1 | C#5/.5 E5/.5 A5/1 A4/1 -/1", reed, 0.2)
    s.melody(8, b, vibes, 0.24)
    second = a + "C#5/.5 E5/.5 G5/.5 E5/.5 C#5/.5 Bb4/.5 G4/1 | D5/.5 A4/.5 F4/.5 A4/.5 D4/1 -/1"
    s.melody(16, second, reed, 0.17)
    s.melody(16, up(bars(second, 4)), marimba, 0.11)
    for i, at, sym in s.each_bar():
        root, fifth = chord(sym, 2)[0], chord(sym, 2)[2]
        for k, f in ((0, root), (1, fifth), (2, root), (3, fifth)):  # tiptoes on the bass
            s.add(at + k, bass(f, 0.3 * s.beat), 0.32)
        for k in (0.5, 1.5, 2.5, 3.5):
            for f in chord(sym, 4)[:3]:
                s.add(at + k, pluck(f, 0.08), 0.04)
            s.add(at + k, shaker(0.02), 0.06)
        for k, f in ((0, 620), (1.5, 820), (2, 620), (3, 980)) if i % 2 == 0 else ((0, 620), (1, 820), (2, 980), (2.5, 1180), (3, 1400)):  # claws on wood, going up
            s.add(at + k, block(f), 0.08)
        s.add(at, kick(), 0.22)
        s.add(at + 2, kick(), 0.16)
    return s.done(1.0, 0.16)


def topgolf() -> np.ndarray:
    """"Glow in the Dark": a night out with a disco beat (E minor to G major, about 118 BPM)."""
    s = Loop("music-topgolf", "Em Em C D Em Em C B7  G D Em C G D Am7 B7  Em Em C D Em C B7 Em", 4)
    a = """E5/1 G5/.5 B5/1 A5/.5 G5/.5 F#5/.5 | E5/1.5 B4/.5 D5/1 E5/1 | C5/.5 E5/.5 G5/1 A5/.5 G5/.5 E5/1 | D5/.5 F#5/.5 A5/1.5 F#5/.5 D5/1
         | E5/1 G5/.5 B5/1 D6/.5 B5/.5 A5/.5 | B5/1.5 G5/.5 E5/1 -/1 | """
    b = """B5/1.5 A5/.5 G5/1 D5/1 | A5/1.5 G5/.5 F#5/1 D5/1 | G5/.5 A5/.5 B5/1 E5/1 G5/1 | E5/.5 G5/.5 C6/1 B5/.5 A5/.5 G5/1
         | B5/1 D6/1 B5/.5 A5/.5 G5/1 | A5/1.5 F#5/.5 D5/2 | C5/.5 E5/.5 A5/1 G5/.5 E5/.5 C5/1 | D#5/.5 F#5/.5 B5/1 A5/.5 F#5/.5 D#5/1"""
    s.melody(0, a + "C5/.5 E5/.5 G5/1 C6/.5 B5/.5 G5/1 | F#5/.5 A5/.5 B5/1 D#5/1 -/1", vibes, 0.26)
    s.melody(8, b, reed, 0.16)
    second = "E5/1 G5/.5 B5/1 A5/.5 G5/.5 F#5/.5 | E5/1.5 B4/.5 D5/1 E5/1 | C5/.5 E5/.5 G5/1 A5/.5 G5/.5 E5/1 | D5/.5 F#5/.5 A5/1.5 F#5/.5 D5/1 | E5/1 G5/.5 B5/1 D6/.5 B5/.5 A5/.5 | G5/.5 E5/.5 C5/1 E5/1 G5/1 | F#5/.5 A5/.5 B5/1 A5/.5 F#5/.5 D#5/1 | E5/2 -/2"
    s.melody(16, second, vibes, 0.24)
    s.melody(16, up(bars(second, 4)), music_box, 0.05)
    for i, at, sym in s.each_bar():
        root = chord(sym, 2)[0]
        for k in range(4):  # the disco bass bounces up an octave after every beat
            s.add(at + k, bass(root, 0.4 * s.beat), 0.30)
            s.add(at + k + 0.5, bass(root * 2, 0.3 * s.beat), 0.20)
            s.add(at + k + 0.5, pluck(root * 4, 0.08), 0.05)
            s.add(at + k, kick(), 0.30)
            s.add(at + k + 0.5, shaker(0.035), 0.08)
        for k in (1, 3):
            s.add(at + k, clap(), 0.12)
        for k in (0.75, 1.5, 2.75, 3.5):  # a choppy guitar
            for f in chord(sym, 4)[:3]:
                s.add(at + k, pluck(f, 0.05), 0.045)
        if i // 8 != 1:  # soft chords glow behind it, and in the middle part lights twinkle instead
            s.add(at, pad(chord(sym, 3), 4 * s.beat), 0.16)
        else:
            for k, f in enumerate(chord(sym, 5)[:3]):
                s.add(at + 2.5 + k * 0.5, music_box(f * 2, 0.2), 0.03)
    return s.done(1.2, 0.2)


TUNES = {"hoops": hoops, "archery": archery, "horse-ride": horse_ride, "golf": golf, "bird-chase": bird_chase, "fishing": fishing,
         "lava": lava, "drone": drone, "pancakes": pancakes, "trampoline": trampoline, "family-ride": family_ride, "snowball": snowball, "garden": garden, "cat-tree": cat_tree, "topgolf": topgolf}

if __name__ == "__main__":
    for game in sys.argv[1:] or TUNES:
        base.RNG = np.random.default_rng(7)  # each tune starts from the same seed, so making one alone gives the same file
        base.write_mp3(f"music-{game}", TUNES[game](), kbps=64)
