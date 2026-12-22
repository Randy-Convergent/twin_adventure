"""Compose and render the game's music and sound effects.

Everything here is original (except two public-domain tunes: the birthday song and a carol): the tunes are written out below as notes, and the instruments are
simple synthesizers made from sine waves and noise. No samples or recordings are used, so the
output is ours to share (see docs/credits.md). Needs numpy and ffmpeg (with libmp3lame).

    python3 tools/audio/make_audio.py            # writes public/assets/audio/*.mp3

The output has fixed names. To use a different track, drop an .mp3 with the same name into
public/assets/audio/ (see docs/swapping-art-and-map.md) and stop running this script.

How a tune is written: each bar is a list of (note, beats). A note is a name such as "E5"
(letter, optional # or b, octave) or "-" for a rest. Chords are one name per bar ("C", "Am",
"G7"). The renderer adds the bass, the accompaniment and a soft room echo.
"""
from __future__ import annotations

import os
import subprocess
import tempfile
import wave

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "assets", "audio")
SR = 44100
RNG = np.random.default_rng(7)  # fixed seed: the same files every run

# ---------------------------------------------------------------------------------- pitches
NOTE_INDEX = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def freq(name: str) -> float:
    """'A4' -> 440.0. Accepts sharps and flats: 'F#4', 'Bb3'."""
    letter, rest = name[0], name[1:]
    semis = NOTE_INDEX[letter]
    while rest and rest[0] in "#b":
        semis += 1 if rest[0] == "#" else -1
        rest = rest[1:]
    midi = 12 * (int(rest) + 1) + semis
    return 440.0 * 2 ** ((midi - 69) / 12)


CHORD_SHAPES = {"": (0, 4, 7), "m": (0, 3, 7), "7": (0, 4, 7, 10), "maj7": (0, 4, 7, 11)}


def chord_tones(symbol: str, octave: int) -> list[float]:
    root = symbol[0] + (symbol[1] if len(symbol) > 1 and symbol[1] in "#b" else "")
    quality = symbol[len(root):]
    base = freq(f"{root}{octave}")
    return [base * 2 ** (s / 12) for s in CHORD_SHAPES[quality]]


# ---------------------------------------------------------------------------------- instruments
def env(n: int, attack: float, decay: float, sustain: float = 0.0, release: float = 0.05) -> np.ndarray:
    """Attack, then an exponential fall towards `sustain`, then a short release at the end."""
    t = np.arange(n) / SR
    a = np.minimum(1.0, t / max(attack, 1e-4))
    d = sustain + (1 - sustain) * np.exp(-np.maximum(0, t - attack) / max(decay, 1e-4))
    r = np.clip((n / SR - t) / release, 0, 1)
    return a * d * r


def tone(f: float, dur: float, partials: list[tuple[float, float]], vibrato: float = 0.0) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    wobble = vibrato * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / 0.25)
    phase = 2 * np.pi * f * (t + wobble / (2 * np.pi * 5.2))
    return sum(amp * np.sin(mult * phase) for mult, amp in partials)


def flute(f: float, dur: float) -> np.ndarray:
    """Soft ocarina-like lead with a little vibrato."""
    dur += 0.12
    sig = tone(f, dur, [(1, 1.0), (2, 0.22), (3, 0.08)], vibrato=0.012)
    breath = RNG.standard_normal(len(sig)) * 0.01
    return (sig + breath) * env(len(sig), 0.03, 0.9, 0.55, 0.12)


def music_box(f: float, dur: float) -> np.ndarray:
    """Bell-like pluck: a pure tone plus a bright partial that fades quickly."""
    n = int((dur + 1.2) * SR)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.9)
    ping = 0.35 * np.sin(2 * np.pi * f * 4.0 * t) * np.exp(-t / 0.08)
    shimmer = 0.12 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t / 0.4)
    return (body + ping + shimmer) * env(n, 0.002, 10, 1, 0.05)


def marimba(f: float, dur: float) -> np.ndarray:
    n = int((dur + 0.5) * SR)
    t = np.arange(n) / SR
    sig = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.28) + 0.25 * np.sin(2 * np.pi * f * 3.9 * t) * np.exp(-t / 0.04)
    return sig * env(n, 0.003, 10, 1, 0.04)


def bass(f: float, dur: float) -> np.ndarray:
    n = int((dur + 0.05) * SR)
    t = np.arange(n) / SR
    sig = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t) * np.exp(-t / 0.1)
    return sig * env(n, 0.008, 0.5, 0.4, 0.06)


def pad(freqs: list[float], dur: float) -> np.ndarray:
    n = int((dur + 0.3) * SR)
    t = np.arange(n) / SR
    sig = np.zeros(n)
    for f in freqs:
        for detune in (0.997, 1.003):
            sig += np.sin(2 * np.pi * f * detune * t) + 0.15 * np.sin(4 * np.pi * f * detune * t)
    return sig / (2 * len(freqs)) * env(n, 0.35, 10, 1, 0.3)


def horn(f: float, dur: float) -> np.ndarray:
    """Friendly brass for the reunion fanfare: several harmonics that brighten as it swells."""
    dur += 0.1
    n = int(dur * SR)
    t = np.arange(n) / SR
    bright = np.minimum(1, t / 0.08)
    sig = sum((0.7 ** k) * (bright if k > 1 else 1) * np.sin(2 * np.pi * f * k * t) for k in range(1, 7))
    return sig * env(n, 0.03, 0.6, 0.6, 0.12)


def noise_hit(dur: float, decay: float, smooth: int) -> np.ndarray:
    n = int(dur * SR)
    x = RNG.standard_normal(n)
    x = x - np.convolve(x, np.ones(smooth) / smooth, mode="same")  # keep the hiss, drop the rumble
    return x * np.exp(-np.arange(n) / SR / decay)


def kick(dur: float = 0.25) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 50 + 70 * np.exp(-t / 0.03)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.09)


# ---------------------------------------------------------------------------------- mixing
class Mix:
    def __init__(self, seconds: float):
        self.buf = np.zeros((int(seconds * SR) + SR * 3, 2))

    def add(self, at: float, sig: np.ndarray, gain: float, pan: float = 0.0) -> None:
        i = int(at * SR)
        sig = sig[: len(self.buf) - i]
        left, right = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        self.buf[i : i + len(sig), 0] += sig * gain * left * 1.414
        self.buf[i : i + len(sig), 1] += sig * gain * right * 1.414


def reverb(x: np.ndarray, seconds: float = 1.6, wet: float = 0.22) -> np.ndarray:
    """A soft room: convolve with a decaying noise burst (a fake impulse response)."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    out = np.empty_like(x)
    for ch in range(2):
        ir = RNG.standard_normal(n) * np.exp(-t / (seconds / 5))
        ir = np.convolve(ir, np.ones(8) / 8, mode="same")  # darker tail
        ir /= np.sqrt(np.sum(ir**2))
        size = 1 << int(np.ceil(np.log2(len(x) + n)))
        wet_sig = np.fft.irfft(np.fft.rfft(x[:, ch], size) * np.fft.rfft(ir, size), size)[: len(x)]
        out[:, ch] = x[:, ch] + wet * wet_sig
    return out


def finish(x: np.ndarray, peak: float) -> np.ndarray:
    return x / np.max(np.abs(x)) * peak


def write_mp3(name: str, x: np.ndarray, mono: bool = False, kbps: int = 128) -> None:
    os.makedirs(OUT, exist_ok=True)
    if mono:
        x = x.mean(axis=1, keepdims=True)
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    with tempfile.TemporaryDirectory() as tmp:
        wav_path = os.path.join(tmp, f"{name}.wav")
        with wave.open(wav_path, "wb") as w:
            w.setnchannels(pcm.shape[1])
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        out = os.path.join(OUT, f"{name}.mp3")
        # -map_metadata -1 and no tags: the files carry no metadata at all
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", wav_path, "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
             "-c:a", "libmp3lame", "-b:a", f"{kbps}k", out],
            check=True,
        )
    print(f"wrote {os.path.relpath(out, ROOT)}  {len(x) / SR:.1f}s")


# ---------------------------------------------------------------------------------- songs
def play_melody(mix: Mix, start: float, beat: float, bars: list[list[tuple[str, float]]], inst, gain: float, pan: float = 0.0) -> None:
    t = start
    for bar in bars:
        for name, beats in bar:
            if name != "-":
                mix.add(t, inst(freq(name), beats * beat * 0.92), gain, pan)
            t += beats * beat


def render_loop(seconds: float, draw) -> np.ndarray:
    """Draw the tune twice and keep the second copy: the echo and any notes still ringing at the
    end of the first copy carry over into the start, so the loop joins without a bump."""
    mix = Mix(seconds * 2)
    draw(mix, 0.0)
    draw(mix, seconds)
    wet = reverb(mix.buf)
    n = int(seconds * SR)
    return wet[n : 2 * n]


# "Neighborhood Stroll": gentle, cheerful walking music for exploring (C major, 104 BPM)
STROLL_CHORDS = ["C", "Am", "F", "G", "C", "Em", "F", "G", "Am", "F", "C", "G", "F", "G", "C", "C"]
STROLL_MELODY = [
    [("E5", 1), ("D5", .5), ("C5", .5), ("G4", 1), ("C5", 1)],
    [("A4", 1), ("C5", .5), ("E5", .5), ("D5", 1.5), ("C5", .5)],
    [("C5", 1), ("A4", .5), ("C5", .5), ("F5", 1), ("E5", 1)],
    [("D5", 2), ("B4", 1), ("G4", 1)],
    [("E5", 1), ("G5", .5), ("E5", .5), ("C5", 1), ("E5", 1)],
    [("B4", 1), ("E5", .5), ("G5", .5), ("E5", 1.5), ("D5", .5)],
    [("C5", .5), ("D5", .5), ("F5", 1), ("A5", 1), ("G5", 1)],
    [("G5", 3), ("-", 1)],
    [("A5", 1), ("G5", .5), ("E5", .5), ("C5", 1), ("E5", 1)],
    [("F5", 1), ("E5", .5), ("D5", .5), ("C5", 1), ("A4", 1)],
    [("G4", 1), ("C5", .5), ("E5", .5), ("G5", 1), ("E5", 1)],
    [("D5", 2), ("B4", 1), ("D5", 1)],
    [("C5", 1), ("F5", 1), ("A5", 1), ("G5", .5), ("F5", .5)],
    [("D5", 1), ("G5", 1), ("B4", 1), ("D5", 1)],
    [("C5", 1), ("E5", .5), ("G5", .5), ("E5", 1), ("D5", 1)],
    [("C5", 2), ("-", 1), ("G4", .5), ("B4", .5)],
]


def stroll() -> np.ndarray:
    beat = 60 / 104
    seconds = len(STROLL_CHORDS) * 4 * beat

    def draw(mix: Mix, start: float) -> None:
        play_melody(mix, start, beat, STROLL_MELODY, flute, 0.30, pan=0.1)
        for i, sym in enumerate(STROLL_CHORDS):
            bar = start + i * 4 * beat
            tones = chord_tones(sym, 4)
            mix.add(bar, pad(chord_tones(sym, 3), 4 * beat), 0.10)
            arp = [tones[0], tones[1], tones[2], tones[1] * 2 if len(tones) < 4 else tones[3], tones[2], tones[1], tones[2], tones[0] * 2]
            for k, f in enumerate(arp):
                mix.add(bar + k * beat / 2, marimba(f, beat / 2), 0.09 if k % 2 else 0.12, pan=-0.35)
            root = chord_tones(sym, 2)[0]
            mix.add(bar, bass(root, 1.4 * beat), 0.30)
            mix.add(bar + 2 * beat, bass(root * 1.5, 0.9 * beat), 0.24)
            mix.add(bar + 3 * beat, bass(root, 0.6 * beat), 0.18)
            for k in range(8):  # shaker on the eighths, kick on 1 and 3
                mix.add(bar + k * beat / 2, noise_hit(0.08, 0.02 if k % 2 else 0.03, 4), 0.025 if k % 2 else 0.04, pan=0.4)
            mix.add(bar, kick(), 0.22)
            mix.add(bar + 2 * beat, kick(), 0.15)

    return finish(render_loop(seconds, draw), 0.85)


# "Home Sweet Home": a music-box waltz for the title and end screens (C major, 3/4, 96 BPM)
WALTZ_CHORDS = ["C", "G", "Am", "Em", "F", "C", "Dm", "G", "C", "G", "Am", "Em", "F", "G", "C", "C"]
WALTZ_MELODY = [
    [("G5", 1), ("E5", 1), ("C5", 1)],
    [("D5", 2), ("B4", 1)],
    [("C5", 1), ("E5", 1), ("A5", 1)],
    [("G5", 2), ("E5", 1)],
    [("F5", 1), ("A5", 1), ("F5", 1)],
    [("E5", 2), ("G5", 1)],
    [("F5", 1), ("E5", 1), ("D5", 1)],
    [("D5", 3)],
    [("G5", 1), ("E5", 1), ("C5", 1)],
    [("B4", 1), ("D5", 1), ("G5", 1)],
    [("A5", 1.5), ("G5", .5), ("E5", 1)],
    [("G5", 2), ("B4", 1)],
    [("C5", 1), ("F5", 1), ("A5", 1)],
    [("G5", 1), ("F5", 1), ("D5", 1)],
    [("C5", 3)],
    [("-", 2), ("G4", 1)],
]


def waltz() -> np.ndarray:
    beat = 60 / 96
    seconds = len(WALTZ_CHORDS) * 3 * beat

    def draw(mix: Mix, start: float) -> None:
        play_melody(mix, start, beat, WALTZ_MELODY, music_box, 0.34, pan=0.15)
        for i, sym in enumerate(WALTZ_CHORDS):
            bar = start + i * 3 * beat
            mix.add(bar, pad(chord_tones(sym, 3), 3 * beat), 0.12)
            root = chord_tones(sym, 3)[0]
            mix.add(bar, music_box(root / 2, beat), 0.22, pan=-0.2)
            upper = chord_tones(sym, 4)[1:3]
            for k in (1, 2):
                for f in upper:
                    mix.add(bar + k * beat, music_box(f, beat * 0.8), 0.09, pan=-0.3)

    return finish(render_loop(seconds, draw), 0.8)


def reunion() -> np.ndarray:
    """Happy fanfare when the twins find Lilly (about 5 seconds, plays once)."""
    beat = 60 / 120
    mix = Mix(6)
    melody = [[("G4", .5), ("C5", .5), ("E5", .5), ("G5", .5), ("A5", 1), ("B5", 1), ("C6", 3)]]
    play_melody(mix, 0.05, beat, melody, horn, 0.22)
    play_melody(mix, 0.05, beat, melody, marimba, 0.18, pan=-0.3)
    for at, sym, beats in ((0, "C", 2), (2, "F", 1), (3, "G", 1), (4, "C", 3)):
        mix.add(0.05 + at * beat, pad(chord_tones(sym, 4), beats * beat), 0.22)
        mix.add(0.05 + at * beat, bass(chord_tones(sym, 2)[0], beats * beat * 0.9), 0.35)
    for k, f in enumerate(["C6", "E6", "G6", "C7", "E7", "G7"]):  # sparkle on the last note
        mix.add(0.05 + 4 * beat + k * 0.07, music_box(freq(f), 0.2), 0.07, pan=0.4)
    swell = noise_hit(1.5, 0.6, 2)[::-1] * 0.5
    mix.add(0.05 + 4 * beat - 0.6, swell[-int(0.6 * SR):], 0.05)
    mix.add(0.05 + 4 * beat, noise_hit(2.0, 0.7, 2), 0.04)
    out = reverb(mix.buf[: int(5.5 * SR)], 1.4, 0.25)
    fade = np.clip((5.5 - np.arange(len(out)) / SR) / 0.5, 0, 1)
    return finish(out * fade[:, None], 0.85)


# ---------------------------------------------------------------------------------- one theme per lost pet
# Lilly's scenario uses "Neighborhood Stroll" and the reunion fanfare above. Stormy and Cubby each
# get their own exploring theme and their own reunion cue (src/services/scenarios.ts picks them).

def glide(points: list[tuple[float, float]], dur: float) -> np.ndarray:
    """A sliding voice (a meow, a yawn): the pitch moves through (time 0..1, frequency) points."""
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    f = np.interp(t, [p[0] for p in points], [p[1] for p in points])
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = np.sin(phase) + 0.3 * np.sin(2 * phase) + 0.1 * np.sin(3 * phase)
    return sig * env(n, 0.04, 10, 1, 0.15)


# "Tiptoe Kitty": Stormy's theme. Sneaky, playful plucks on tiptoe (C major, 112 BPM)
TIPTOE_CHORDS = ["Dm", "G7", "C", "Am", "Dm", "G7", "C", "C", "F", "Fm", "C", "Am", "Dm", "G7", "C", "C"]
TIPTOE_MELODY = [
    [("D5", .5), ("-", .5), ("F5", .5), ("-", .5), ("A5", .5), ("G5", .5), ("F5", 1)],
    [("G5", .5), ("-", .5), ("B4", .5), ("-", .5), ("D5", .5), ("F5", .5), ("E5", 1)],
    [("E5", .5), ("G5", .5), ("C6", 1), ("B5", .5), ("A5", .5), ("G5", 1)],
    [("A5", 1.5), ("E5", .5), ("C5", 2)],
    [("F5", .5), ("-", .5), ("D5", .5), ("-", .5), ("F5", .5), ("A5", .5), ("D6", 1)],
    [("C6", .5), ("B5", .5), ("A5", .5), ("G5", .5), ("F5", 1), ("D5", 1)],
    [("E5", .5), ("D5", .5), ("C5", .5), ("E5", .5), ("G5", 1), ("E5", 1)],
    [("C5", 2), ("-", 1), ("G4", 1)],
    [("A4", .5), ("C5", .5), ("F5", 1), ("E5", .5), ("F5", .5), ("A5", 1)],
    [("Ab5", 1.5), ("G5", .5), ("F5", 1), ("C5", 1)],
    [("E5", .5), ("-", .5), ("G5", .5), ("-", .5), ("E5", .5), ("D5", .5), ("C5", 1)],
    [("A4", 1), ("C5", 1), ("E5", 1), ("A5", 1)],
    [("F5", .5), ("E5", .5), ("D5", .5), ("F5", .5), ("A5", 1), ("F5", 1)],
    [("G5", .5), ("F5", .5), ("E5", .5), ("D5", .5), ("B4", 1), ("G4", 1)],
    [("C5", .5), ("E5", .5), ("G5", .5), ("C6", .5), ("B5", .5), ("G5", .5), ("E5", 1)],
    [("C5", 1), ("-", 1), ("G4", .5), ("A4", .5), ("B4", 1)],
]


def tiptoe() -> np.ndarray:
    beat = 60 / 112
    seconds = len(TIPTOE_CHORDS) * 4 * beat

    def draw(mix: Mix, start: float) -> None:
        play_melody(mix, start, beat, TIPTOE_MELODY, marimba, 0.34, pan=0.15)
        play_melody(mix, start, beat, [[(n[:-1] + str(int(n[-1]) + 1) if n != "-" else n, b) for n, b in bar] for bar in TIPTOE_MELODY],
                    music_box, 0.05, pan=0.3)  # a faint sparkle an octave up
        for i, sym in enumerate(TIPTOE_CHORDS):
            bar = start + i * 4 * beat
            low = chord_tones(sym, 2)
            for k, f in enumerate([low[0], low[2], low[0] * 2, low[2]]):  # plucked walking bass
                mix.add(bar + k * beat, marimba(f, 0.3 * beat), 0.30, pan=-0.2)
            for k in (1, 3):  # soft chord stabs and a finger snap on 2 and 4
                for f in chord_tones(sym, 4)[:3]:
                    mix.add(bar + k * beat, music_box(f, 0.2 * beat), 0.05, pan=-0.35)
                mix.add(bar + k * beat, noise_hit(0.05, 0.012, 3), 0.05, pan=0.3)
            mix.add(bar, pad(chord_tones(sym, 3), 4 * beat), 0.05)

    return finish(render_loop(seconds, draw), 0.85)


# "Sunny Nap": Cubby's theme. A slow, sleepy lullaby on a warm afternoon (G major, 76 BPM)
NAP_CHORDS = ["G", "Em", "C", "D7", "G", "Bm", "C", "D", "Em", "C", "G", "D", "C", "D7", "G", "G"]
NAP_MELODY = [
    [("B4", 1.5), ("D5", .5), ("G5", 2)],
    [("E5", 1), ("G5", 1), ("B4", 2)],
    [("C5", 1), ("E5", 1), ("G5", 1.5), ("E5", .5)],
    [("D5", 3), ("-", 1)],
    [("D5", 1), ("B4", 1), ("D5", 1), ("G5", 1)],
    [("F#5", 2), ("D5", 1), ("B4", 1)],
    [("E5", 1.5), ("D5", .5), ("C5", 1), ("E5", 1)],
    [("D5", 3), ("A4", 1)],
    [("B4", 1), ("E5", 1), ("G5", 1.5), ("F#5", .5)],
    [("E5", 2), ("C5", 2)],
    [("D5", 1), ("G5", 1), ("B5", 1.5), ("A5", .5)],
    [("A5", 2), ("F#5", 2)],
    [("G5", 1), ("E5", 1), ("C5", 1), ("E5", 1)],
    [("D5", 1), ("F#5", 1), ("A5", 1), ("C5", 1)],
    [("B4", 2), ("D5", 1), ("G4", 1)],
    [("G4", 3), ("-", 1)],
]


def nap() -> np.ndarray:
    beat = 60 / 76
    seconds = len(NAP_CHORDS) * 4 * beat

    def draw(mix: Mix, start: float) -> None:
        play_melody(mix, start, beat, NAP_MELODY, flute, 0.28, pan=0.1)
        for i, sym in enumerate(NAP_CHORDS):
            bar = start + i * 4 * beat
            mix.add(bar, pad(chord_tones(sym, 3), 4 * beat), 0.13)
            tones = chord_tones(sym, 4)
            for k, f in enumerate([tones[0], tones[1], tones[2], tones[1]]):  # a slow music-box rocking
                mix.add(bar + k * beat, music_box(f, beat), 0.08, pan=-0.3)
            mix.add(bar, bass(chord_tones(sym, 2)[0], 3.6 * beat), 0.24)

    return finish(render_loop(seconds, draw), 0.8)


def reunion_stormy() -> np.ndarray:
    """Stormy is found: a happy 'mrrrow!' and a bouncy plucked fanfare (about 4.5 seconds)."""
    beat = 60 / 132
    mix = Mix(6)
    mix.add(0.02, glide([(0, freq("A5")), (0.35, freq("E6")), (1, freq("C6"))], 0.45), 0.10, pan=0.2)  # mrrrow!
    melody = [[("C5", .5), ("E5", .5), ("G5", .5), ("C6", .5), ("A5", .5), ("C6", .5), ("E6", 3)]]
    play_melody(mix, 0.55, beat, melody, marimba, 0.30, pan=-0.1)
    play_melody(mix, 0.55, beat, melody, music_box, 0.12, pan=0.3)
    for at, sym, beats in ((0, "C", 2), (2, "F", 1), (3, "C", 3)):
        mix.add(0.55 + at * beat, pad(chord_tones(sym, 4), beats * beat), 0.20)
        mix.add(0.55 + at * beat, bass(chord_tones(sym, 2)[0], beats * beat * 0.9), 0.32)
    for k, f in enumerate(["G6", "C7", "E7", "G7"]):
        mix.add(0.55 + 3 * beat + k * 0.06, music_box(freq(f), 0.2), 0.06, pan=0.4)
    out = reverb(mix.buf[: int(4.6 * SR)], 1.2, 0.22)
    fade = np.clip((4.6 - np.arange(len(out)) / SR) / 0.5, 0, 1)
    return finish(out * fade[:, None], 0.85)


def reunion_cubby() -> np.ndarray:
    """Cubby is found: a big sleepy yawn, then a soft, warm music-box fanfare (about 5 seconds)."""
    beat = 60 / 100
    mix = Mix(7)
    mix.add(0.02, glide([(0, freq("D5")), (0.3, freq("A5")), (1, freq("D4"))], 0.9), 0.09, pan=-0.1)  # yaaawn
    melody = [[("D5", .5), ("G5", .5), ("B5", .5), ("D6", .5), ("C6", 1), ("B5", 1), ("G5", 3)]]
    play_melody(mix, 1.0, beat, melody, flute, 0.22)
    play_melody(mix, 1.0, beat, melody, music_box, 0.16, pan=0.3)
    for at, sym, beats in ((0, "G", 2), (2, "C", 1), (3, "D", 1), (4, "G", 3)):
        mix.add(1.0 + at * beat, pad(chord_tones(sym, 4), beats * beat), 0.20)
        mix.add(1.0 + at * beat, bass(chord_tones(sym, 2)[0], beats * beat * 0.9), 0.30)
    out = reverb(mix.buf[: int(5.6 * SR)], 1.6, 0.26)
    fade = np.clip((5.6 - np.arange(len(out)) / SR) / 0.6, 0, 1)
    return finish(out * fade[:, None], 0.85)


# ---------------------------------------------------------------------------------- sound effects
def sfx(length: float, draw, room: float = 0.15) -> np.ndarray:
    mix = Mix(length)
    draw(mix)
    out = reverb(mix.buf[: int(length * SR)], 0.6, room)
    fade = np.clip((length - np.arange(len(out)) / SR) / 0.05, 0, 1)
    return finish(out * fade[:, None], 0.8)


def sfx_clue() -> np.ndarray:
    """Found a clue: a quick rising sparkle."""
    def draw(m: Mix) -> None:
        for k, f in enumerate(["C6", "E6", "G6", "C7"]):
            m.add(k * 0.06, music_box(freq(f), 0.15), 0.3 if k < 3 else 0.4)
    return sfx(1.0, draw)


def sfx_talk() -> np.ndarray:
    """Someone starts talking: a soft two-note 'boop'."""
    def draw(m: Mix) -> None:
        m.add(0, marimba(freq("G5"), 0.05), 0.4)
        m.add(0.07, marimba(freq("C6"), 0.08), 0.4)
    return sfx(0.35, draw, 0.1)


def sfx_goal() -> np.ndarray:
    """A new goal appears: a gentle two-note chime."""
    def draw(m: Mix) -> None:
        m.add(0, music_box(freq("E6"), 0.2), 0.35)
        m.add(0.12, music_box(freq("A6"), 0.3), 0.35)
    return sfx(0.9, draw)


def sfx_swap() -> np.ndarray:
    """Swap twins: a little upward swish."""
    n = int(0.28 * SR)
    t = np.arange(n) / SR
    f = 380 + 900 * (t / t[-1]) ** 1.5
    whistle = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / t[-1]) ** 2
    air = noise_hit(0.28, 1.0, 3) * np.sin(np.pi * t / t[-1])

    def draw(m: Mix) -> None:
        m.add(0, whistle, 0.25)
        m.add(0, air, 0.06)
    return sfx(0.4, draw, 0.1)


def sfx_jump() -> np.ndarray:
    """Jump: a soft springy 'boing' that rises."""
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    f = 260 + 520 * (1 - np.exp(-t / 0.08))
    wobble = 1 + 0.03 * np.sin(2 * np.pi * 18 * t)
    sig = np.sin(2 * np.pi * np.cumsum(f * wobble) / SR) * env(n, 0.005, 0.12, 0.0, 0.05)

    def draw(m: Mix) -> None:
        m.add(0, sig, 0.5)
    return sfx(0.35, draw, 0.08)


def sfx_tap() -> np.ndarray:
    """Button tap: a tiny wooden 'tock'."""
    def draw(m: Mix) -> None:
        m.add(0, marimba(freq("C6"), 0.02), 0.5)
    return sfx(0.2, draw, 0.05)


def sfx_gate() -> np.ndarray:
    """A wooden yard gate: the latch clicks, then a short, friendly hinge creak."""
    n = int(0.32 * SR)
    t = np.arange(n) / SR
    f = 620 - 240 * (t / t[-1]) + 40 * np.sin(2 * np.pi * 23 * t)  # a wobbly squeak sliding down
    creak = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.25 + np.sin(2 * np.pi * np.cumsum(f) / SR)
    creak *= env(n, 0.02, 0.2, 0.0, 0.08)

    def draw(m: Mix) -> None:
        m.add(0, marimba(freq("A5"), 0.02), 0.35)  # latch click
        m.add(0, noise_hit(0.03, 1.0, 5), 0.15)
        m.add(0.05, creak, 0.12)
    return sfx(0.45, draw, 0.08)


def sfx_boing() -> np.ndarray:
    """Trampoline: a deep, wobbly spring 'boinnng' that dips and then swoops up (the game speeds
    it up for higher bounces)."""
    n = int(0.55 * SR)
    t = np.arange(n) / SR
    f = 150 + 90 * np.exp(-t / 0.03) + 420 * (1 - np.exp(-t / 0.22))
    wobble = 1 + 0.06 * np.sin(2 * np.pi * 11 * t) * np.exp(-t / 0.4)
    phase = 2 * np.pi * np.cumsum(f * wobble) / SR
    sig = (np.sin(phase) + 0.3 * np.sin(2 * phase)) * env(n, 0.004, 0.3, 0.0, 0.1)
    thump = np.sin(2 * np.pi * np.cumsum(90 * np.exp(-t[: int(0.08 * SR)] / 0.04) + 50) / SR) * env(int(0.08 * SR), 0.002, 0.05, 0.0, 0.02)

    def draw(m: Mix) -> None:
        m.add(0, thump, 0.5)
        m.add(0, sig, 0.4)
    return sfx(0.6, draw, 0.1)


# ---------------------------------------------------------------------------------- the outdoors
def band_noise(seconds: float, low: float, high: float) -> np.ndarray:
    """Noise with only the pitches between `low` and `high` Hz (soft edges). It is built from its
    spectrum, so its end runs smoothly into its start and it can loop."""
    n = int(seconds * SR)
    f = np.fft.rfftfreq(n, 1 / SR)
    shape = 1 / (1 + (low / np.maximum(f, 1)) ** 4) / (1 + (f / high) ** 4)
    x = np.fft.irfft(np.fft.rfft(RNG.standard_normal(n)) * shape, n)
    return x / np.max(np.abs(x))


def sfx_step(surface: str) -> np.ndarray:
    """One footstep: a swish on grass, a soft tap on hard ground, a crunch on dirt or bark chips."""
    def draw(m: Mix) -> None:
        if surface == "grass":
            n = int(0.11 * SR)
            m.add(0, band_noise(0.11, 500, 2600) * np.sin(np.pi * np.arange(n) / n) ** 1.5, 0.5)
            m.add(0, kick(0.08) * env(int(0.08 * SR), 0.004, 0.03), 0.12)
        elif surface == "hard":
            # mostly middle pitches: a tablet's small speakers can't play a deep thump
            m.add(0, kick(0.09) * env(int(0.09 * SR), 0.002, 0.03), 0.10)
            m.add(0, tone(340, 0.06, [(1, 1.0), (2.3, 0.4)]) * env(int(0.06 * SR), 0.002, 0.014), 0.35)
            m.add(0, band_noise(0.05, 700, 3200) * env(int(0.05 * SR), 0.001, 0.010), 0.45)
        else:
            for k in range(7):  # little grains shifting underfoot
                at = 0.012 * k + RNG.uniform(0, 0.008)
                m.add(at, band_noise(0.03, 900, 4500) * env(int(0.03 * SR), 0.001, 0.007), RNG.uniform(0.2, 0.5))
            m.add(0, kick(0.08) * env(int(0.08 * SR), 0.003, 0.03), 0.2)
    return sfx(0.16, draw, 0.03)


def knock(m: Mix, at: float, gain: float, pitch: float = 1.0) -> None:
    """Wood meeting wood: a low thump with a short clack on top."""
    m.add(at, kick(0.16), gain * 0.4)
    m.add(at, tone(260 * pitch, 0.14, [(1, 1.0), (1.8, 0.5), (3.1, 0.25)]) * env(int(0.14 * SR), 0.002, 0.03), gain * 0.7)
    m.add(at, band_noise(0.04, 500, 2500) * env(int(0.04 * SR), 0.001, 0.010), gain * 0.6)


def sfx_gate_shut() -> np.ndarray:
    """The yard gate swings shut: a wooden knock, then the latch drops."""
    def draw(m: Mix) -> None:
        knock(m, 0, 0.5, 1.3)
        m.add(0.09, marimba(freq("A5"), 0.02), 0.22)
        m.add(0.09, noise_hit(0.03, 0.01, 5), 0.10)
    return sfx(0.4, draw, 0.08)


def sfx_door() -> np.ndarray:
    """A house door: the handle clicks, the hinge sighs, and it closes with a soft thud."""
    n = int(0.34 * SR)
    t = np.arange(n) / SR
    f = 250 + 90 * (t / t[-1]) + 12 * np.sin(2 * np.pi * 17 * t)
    phase = 2 * np.pi * np.cumsum(f) / SR
    hinge = (np.sin(phase) + 0.4 * np.sin(2 * phase) + 0.2 * np.sin(3 * phase)) * np.sin(np.pi * t / t[-1]) ** 2

    def draw(m: Mix) -> None:
        m.add(0, marimba(freq("E5"), 0.02), 0.25)
        m.add(0.05, marimba(freq("B4"), 0.02), 0.2)
        m.add(0.1, hinge, 0.09)
        knock(m, 0.55, 0.55)
    return sfx(0.95, draw, 0.12)


def woof(dur: float, top: float) -> np.ndarray:
    """One bark: a buzzy voice whose pitch jumps up and falls, through a mouth that opens and shuts."""
    n = int(dur * SR)
    u = np.arange(n) / n
    f = top * (0.62 + 0.38 * np.sin(np.pi * np.minimum(1, u * 1.25) ** 0.6))
    phase = 2 * np.pi * np.cumsum(f) / SR
    mouth = 500 + 900 * np.sin(np.pi * u) ** 0.7
    voice = np.zeros(n)
    for k in range(1, 13):  # each harmonic is loudest when it is near the mouth's pitch
        voice += np.sin(k * phase) * (np.exp(-(((k * f - mouth) / 520) ** 2)) + 0.12 / k)
    voice += 0.35 * band_noise(dur, 500, 2200)
    return voice * env(n, 0.012, 0.12, 0.15, 0.05)


def sfx_bark() -> np.ndarray:
    """A happy dog: 'woof woof!'"""
    def draw(m: Mix) -> None:
        m.add(0, woof(0.17, 400), 0.4)
        m.add(0.25, woof(0.2, 440), 0.45)
    return sfx(0.65, draw, 0.12)


def sfx_beep() -> np.ndarray:
    """A small car's polite horn: 'beep beep!', two notes at once with rounded edges."""
    def toot(dur: float) -> np.ndarray:
        n = int(dur * SR)
        t = np.arange(n) / SR
        tone = sum(np.sin(2 * np.pi * f * k * t) / k ** 1.6 for f in (freq("F4"), freq("A4")) for k in (1, 2, 3, 4, 5))
        return tone * np.minimum(1, np.minimum(t / 0.015, (t[-1] - t) / 0.04))

    def draw(m: Mix) -> None:
        m.add(0, toot(0.11), 0.3)
        m.add(0.18, toot(0.17), 0.3)
    return sfx(0.5, draw, 0.08)


# How long each ambience loops for. src/services/audio-plan.ts (AMBIENCE_LOOP) repeats exactly this
# much of the file; the extra LOOP_TAIL covers the silence an mp3 adds at its ends.
LOOPS = {"amb-birds": 24.0, "amb-creek": 8.0}
LOOP_TAIL = 0.4


def add_around(buf: np.ndarray, at: float, sig: np.ndarray, gain: float) -> None:
    """Mix a sound into a loop; whatever runs past the end carries on at the start."""
    np.add.at(buf, (int(at * SR) + np.arange(len(sig))) % len(buf), sig * gain)


def with_tail(loop: np.ndarray, peak: float) -> np.ndarray:
    return finish(np.concatenate([loop, loop[: int(LOOP_TAIL * SR)]]), peak)[:, None]


def chirp(points: list[tuple[float, float]], dur: float) -> np.ndarray:
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    f = np.interp(t, [p[0] for p in points], [p[1] for p in points])
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t) ** 0.8


def amb_birds() -> np.ndarray:
    """A sunny yard: a few birds calling to each other, near and far, over a light breeze."""
    seconds = LOOPS["amb-birds"]
    buf = np.zeros(int(seconds * SR))
    t = np.arange(len(buf)) / SR
    buf += band_noise(seconds, 150, 700) * (0.6 + 0.4 * np.sin(2 * np.pi * 2 * t / seconds)) * 0.10

    def tweets(at: float, gain: float) -> None:  # tweet-tweet-tweet
        for k in range(4):
            add_around(buf, at + k * 0.17, chirp([(0, 3300), (0.4, 4300), (1, 3500)], 0.10), gain)

    def whistle(at: float, gain: float) -> None:  # fee-bee: one high note, one lower
        add_around(buf, at, chirp([(0, 3500), (1, 3420)], 0.34), gain)
        add_around(buf, at + 0.42, chirp([(0, 2950), (1, 2900)], 0.40), gain)

    def trill(at: float, gain: float) -> None:
        for k in range(9):
            add_around(buf, at + k * 0.065, chirp([(0, 4500), (1, 3700)], 0.045), gain * (0.5 + 0.5 * np.sin(np.pi * (k + 1) / 10)))

    for call, at, gain in ((whistle, 0.8, 0.5), (tweets, 3.6, 0.3), (trill, 6.1, 0.25), (whistle, 9.2, 0.25), (tweets, 11.4, 0.5),
                           (tweets, 12.6, 0.2), (whistle, 15.5, 0.45), (trill, 18.3, 0.4), (tweets, 20.4, 0.25), (whistle, 22.9, 0.3)):
        call(at, gain)
    return with_tail(buf, 0.8)


def amb_creek() -> np.ndarray:
    """The creek: a soft rush of water with bubbles popping through it."""
    seconds = LOOPS["amb-creek"]
    buf = np.zeros(int(seconds * SR))
    t = np.arange(len(buf)) / SR
    buf += band_noise(seconds, 300, 1400) * (0.8 + 0.2 * np.sin(2 * np.pi * 3 * t / seconds)) * 0.5
    for _ in range(int(seconds * 16)):  # a bubble is a tiny note that slides up as it pops
        f, dur = RNG.uniform(380, 1300), RNG.uniform(0.03, 0.09)
        add_around(buf, RNG.uniform(0, seconds), chirp([(0, f), (1, f * RNG.uniform(1.2, 1.7))], dur), RNG.uniform(0.04, 0.22))
    return with_tail(buf, 0.8)


def sfx_splash() -> np.ndarray:
    """Something small plops into the creek: a round 'bloop', a spray of water and two drips."""
    spray = band_noise(0.5, 700, 3800) * np.exp(-np.arange(int(0.5 * SR)) / (0.11 * SR))
    spray[: int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))

    def draw(m: Mix) -> None:
        m.add(0, chirp([(0, 420), (0.4, 260), (1, 720)], 0.14), 0.5)
        m.add(0.03, spray, 0.4)
        m.add(0.26, chirp([(0, 700), (1, 1150)], 0.06), 0.22)
        m.add(0.38, chirp([(0, 900), (1, 1400)], 0.05), 0.14)
    return sfx(0.7, draw, 0.12)


def sfx_shutter() -> np.ndarray:
    """A camera's shutter: two quick clicks, the second a little lower, over a tiny whirr."""
    def click(freq: float) -> np.ndarray:
        n = int(0.035 * SR)
        fade = np.exp(-np.arange(n) / (0.006 * SR))
        return (band_noise(0.035, freq, freq * 3) + 0.4 * chirp([(0, freq), (1, freq * 0.6)], 0.035)[:n]) * fade

    def draw(m: Mix) -> None:
        m.add(0, click(1900), 0.8)
        m.add(0.05, band_noise(0.05, 900, 2200), 0.08)
        m.add(0.11, click(1300), 0.7)
    return sfx(0.3, draw, 0.05)


# "Happy Birthday to You" (a public-domain tune) in this game's own arrangement, for the birthday
# ending. The game shows the words line by line at 0, 6, 12 and 18 beats, so `song` in
# src/services/birthday.ts must match if the tempo changes.
BIRTHDAY_BEAT = 0.6
BIRTHDAY_CHORDS = [(1, "C"), (4, "G"), (7, "G"), (10, "C"), (13, "C"), (16, "F"), (19, "C"), (20, "G7"), (22, "C")]
BIRTHDAY_MELODY = [
    [("G4", .75), ("G4", .25)],
    [("A4", 1), ("G4", 1), ("C5", 1)],
    [("B4", 2), ("G4", .75), ("G4", .25)],
    [("A4", 1), ("G4", 1), ("D5", 1)],
    [("C5", 2), ("G4", .75), ("G4", .25)],
    [("G5", 1), ("E5", 1), ("C5", 1)],
    [("B4", 1), ("A4", 1), ("F5", .75), ("F5", .25)],
    [("E5", 1), ("C5", 1), ("D5", 1)],
    [("C5", 3)],
]


def birthday_song() -> np.ndarray:
    """Music box and flute over a soft waltz, 15 seconds, plays once."""
    beat, length = BIRTHDAY_BEAT, 15.0
    mix = Mix(length)
    play_melody(mix, 0.02, beat, BIRTHDAY_MELODY, music_box, 0.32, pan=0.2)
    play_melody(mix, 0.02, beat, BIRTHDAY_MELODY, flute, 0.16, pan=-0.1)
    for i, (at, sym) in enumerate(BIRTHDAY_CHORDS):
        until = BIRTHDAY_CHORDS[i + 1][0] if i + 1 < len(BIRTHDAY_CHORDS) else 25
        mix.add(0.02 + at * beat, pad(chord_tones(sym, 3), (until - at) * beat), 0.14)
        for b in range(at, until):
            on_one = (b - 1) % 3 == 0
            if on_one or b == at:
                mix.add(0.02 + b * beat, bass(chord_tones(sym, 2)[0], beat), 0.3)
            else:
                for f in chord_tones(sym, 4)[1:3]:
                    mix.add(0.02 + b * beat, marimba(f, beat * 0.6), 0.09, pan=-0.35)
    for k, name in enumerate(["C6", "E6", "G6", "C7"]):
        mix.add(0.02 + 22 * beat + k * 0.09, music_box(freq(name), 0.3), 0.08, pan=0.4)
    out = reverb(mix.buf[: int(length * SR)], 1.6, 0.25)
    fade = np.clip((length - np.arange(len(out)) / SR) / 0.8, 0, 1)
    return finish(out * fade[:, None], 0.85)


def sfx_puff() -> np.ndarray:
    """A little puff of breath on a candle."""
    n = int(0.28 * SR)
    t = np.arange(n) / SR
    air = band_noise(0.28, 300, 2200) * np.minimum(1, t / 0.04) * np.exp(-t / 0.08)
    return sfx(0.4, lambda m: m.add(0, air, 0.5), 0.08)


# "We Wish You a Merry Christmas" (a traditional, public-domain carol) in this game's own
# arrangement, for the Christmas ending. The game shows the words line by line at 0, 6, 12, 18, 24,
# 36 and 42 beats: `song` in src/services/christmas.ts must match if the tempo changes.
CAROL_BEAT = 0.4
CAROL_CHORDS = ["G", "C", "A7", "D", "B7", "Em", "D7", "G", "G", "D", "A7", "D", "G", "D", "D7", "G"]
CAROL_MELODY = [
    [("D4", 1)],
    [("G4", 1), ("G4", .5), ("A4", .5), ("G4", .5), ("F#4", .5)], [("E4", 1), ("E4", 1), ("E4", 1)],
    [("A4", 1), ("A4", .5), ("B4", .5), ("A4", .5), ("G4", .5)], [("F#4", 1), ("D4", 1), ("D4", 1)],
    [("B4", 1), ("B4", .5), ("C5", .5), ("B4", .5), ("A4", .5)], [("G4", 1), ("E4", 1), ("D4", .5), ("D4", .5)],
    [("E4", 1), ("A4", 1), ("F#4", 1)], [("G4", 2), ("D4", 1)],
    [("G4", 1), ("G4", 1), ("G4", 1)], [("F#4", 2), ("F#4", 1)],
    [("G4", 1), ("F#4", 1), ("E4", 1)], [("D4", 2), ("A4", 1)],
    [("B4", 1), ("A4", .5), ("A4", .5), ("G4", .5), ("G4", .5)], [("D5", 1), ("D4", 1), ("D4", .5), ("D4", .5)],
    [("E4", 1), ("A4", 1), ("F#4", 1)], [("G4", 3)],
]


def sleigh(gain: float = 1.0) -> np.ndarray:
    """One shake of sleigh bells: high, slightly clashing rings over a little hiss."""
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    ring = sum(np.sin(2 * np.pi * f * t) for f in (4210, 5130, 6270, 7440)) / 4
    return (ring + 0.5 * band_noise(0.16, 4000, 9000)) * np.exp(-t / 0.04) * np.minimum(1, t / 0.004) * gain


def carol() -> np.ndarray:
    """Music box and flute over a skipping waltz with sleigh bells, 21 seconds, plays once."""
    beat, length = CAROL_BEAT, 21.0
    mix = Mix(length)
    play_melody(mix, 0.02, beat, CAROL_MELODY, music_box, 0.32, pan=0.2)
    play_melody(mix, 0.02, beat, CAROL_MELODY, flute, 0.18, pan=-0.1)
    for i, sym in enumerate(CAROL_CHORDS):
        at = 0.02 + (1 + 3 * i) * beat
        mix.add(at, pad(chord_tones(sym, 3), 3 * beat), 0.14)
        mix.add(at, bass(chord_tones(sym, 2)[0], beat), 0.3)
        for b in range(3):
            mix.add(at + b * beat, sleigh(), 0.07 if b == 0 else 0.04, pan=0.3)
            if b:
                for f in chord_tones(sym, 4)[1:3]:
                    mix.add(at + b * beat, marimba(f, beat * 0.6), 0.09, pan=-0.35)
    for k, name in enumerate(["G5", "B5", "D6", "G6"]):
        mix.add(0.02 + 47 * beat + k * 0.09, music_box(freq(name), 0.3), 0.1, pan=0.4)
    out = reverb(mix.buf[: int(length * SR)], 1.6, 0.25)
    fade = np.clip((length - np.arange(len(out)) / SR) / 0.8, 0, 1)
    return finish(out * fade[:, None], 0.85)


def sfx_bell() -> np.ndarray:
    """A little bell for each light on the Christmas tree."""
    def draw(m: Mix) -> None:
        m.add(0, music_box(freq("G6"), 0.1), 0.35)
        m.add(0.03, sleigh(), 0.12)
    return sfx(0.5, draw, 0.08)


if __name__ == "__main__":
    write_mp3("music-stroll", stroll())
    write_mp3("music-waltz", waltz())
    write_mp3("jingle-reunion", reunion())
    write_mp3("sfx-clue", sfx_clue(), mono=True, kbps=96)
    write_mp3("sfx-talk", sfx_talk(), mono=True, kbps=96)
    write_mp3("sfx-goal", sfx_goal(), mono=True, kbps=96)
    write_mp3("sfx-swap", sfx_swap(), mono=True, kbps=96)
    write_mp3("sfx-tap", sfx_tap(), mono=True, kbps=96)
    write_mp3("sfx-jump", sfx_jump(), mono=True, kbps=96)
    write_mp3("sfx-gate", sfx_gate(), mono=True, kbps=96)
    # added after the others so the files above come out exactly the same (they share one random seed)
    write_mp3("music-tiptoe", tiptoe())
    write_mp3("music-nap", nap())
    write_mp3("jingle-stormy", reunion_stormy())
    write_mp3("jingle-cubby", reunion_cubby())
    write_mp3("sfx-boing", sfx_boing(), mono=True, kbps=96)
    for ground in ("grass", "hard", "dirt"):
        write_mp3(f"sfx-step-{ground}", sfx_step(ground), mono=True, kbps=96)
    write_mp3("sfx-gate-shut", sfx_gate_shut(), mono=True, kbps=96)
    write_mp3("sfx-door", sfx_door(), mono=True, kbps=96)
    write_mp3("sfx-bark", sfx_bark(), mono=True, kbps=96)
    write_mp3("amb-birds", amb_birds(), mono=True, kbps=64)
    write_mp3("amb-creek", amb_creek(), mono=True, kbps=64)
    write_mp3("sfx-splash", sfx_splash(), mono=True, kbps=96)
    write_mp3("sfx-beep", sfx_beep(), mono=True, kbps=96)
    write_mp3("sfx-shutter", sfx_shutter(), mono=True, kbps=96)
    write_mp3("jingle-birthday", birthday_song())
    write_mp3("sfx-puff", sfx_puff(), mono=True, kbps=96)
    write_mp3("jingle-christmas", carol())
    write_mp3("sfx-bell", sfx_bell(), mono=True, kbps=96)
