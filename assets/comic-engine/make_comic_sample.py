# -*- coding: utf-8 -*-
from __future__ import annotations

import json
import math
import random
import struct
import subprocess
import sys
import wave
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 2560, 1440
OUT_W, OUT_H = 1920, 1080
FONT = "C:/Windows/Fonts/msyh.ttc"
FONT_BOLD = "C:/Windows/Fonts/msyhbd.ttc"
FONT_KAI = "C:/Windows/Fonts/simkai.ttf"
FFMPEG = "ffmpeg"
FFPROBE = "ffprobe"
DEFAULT_PROJECT = Path(r"D:\AI-OS\AI漫剧项目\青岚一剑入梦")
PROJECT = DEFAULT_PROJECT
WORK = PROJECT / "work"
TITLE_MAIN = "青岚"
TITLE_SUB = "一剑入梦"
PROJECT_DATA: dict = {}
SCENES: list[dict] = []


def load_project(project_dir: Path) -> None:
    global PROJECT, WORK, TITLE_MAIN, TITLE_SUB, PROJECT_DATA, SCENES
    PROJECT = project_dir.resolve()
    WORK = PROJECT / "work"
    PROJECT_DATA = json.loads((PROJECT / "project.json").read_text(encoding="utf-8"))
    TITLE_MAIN = str(PROJECT_DATA.get("titleMain") or "青岚")
    TITLE_SUB = str(PROJECT_DATA.get("titleSub") or "一剑入梦")
    SCENES = list(PROJECT_DATA.get("shots") or [])
    if not SCENES:
        raise ValueError("project.json 没有 shots")


def set_stage(name: str, status: str, detail: str = "") -> None:
    path = PROJECT / "state.json"
    state = {}
    if path.exists():
        try:
            state = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            state = {}
    state["project"] = PROJECT_DATA.get("title", "")
    state["updatedAt"] = datetime.now().isoformat(timespec="seconds")
    state.setdefault("stages", {})[name] = {
        "status": status,
        "detail": detail,
        "updatedAt": state["updatedAt"],
    }
    path.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")

INK = (24, 42, 33)
JADE = (73, 122, 92)
MIST = (231, 242, 231)
CREAM = (247, 242, 226)
GOLD = (183, 166, 112)


def rgb(value: tuple[int, int, int], alpha: int = 255) -> tuple[int, int, int, int]:
    return value[0], value[1], value[2], alpha


def font(size: int, bold: bool = False, kai: bool = False) -> ImageFont.FreeTypeFont:
    path = FONT_KAI if kai else FONT_BOLD if bold else FONT
    return ImageFont.truetype(path, size)


def gradient(size: tuple[int, int], top: tuple[int, int, int], bottom: tuple[int, int, int]) -> Image.Image:
    width, height = size
    image = Image.new("RGB", size)
    draw = ImageDraw.Draw(image)
    for y in range(height):
        ratio = y / max(1, height - 1)
        color = tuple(round(top[i] + (bottom[i] - top[i]) * ratio) for i in range(3))
        draw.line((0, y, width, y), fill=color)
    return image


def grain(image: Image.Image, amount: float = 0.035) -> Image.Image:
    noise = Image.effect_noise(image.size, 18).convert("RGB")
    return Image.blend(image, noise, amount)


def vignette(image: Image.Image) -> Image.Image:
    width, height = image.size
    mask = Image.new("L", image.size, 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((-width * 0.18, -height * 0.22, width * 1.18, height * 1.22), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(120))
    dark = Image.new("RGB", image.size, (10, 22, 17))
    return Image.composite(image, dark, mask)


def mountain_layer(
    image: Image.Image,
    points: list[tuple[int, int]],
    color: tuple[int, int, int, int],
    blur: float = 0,
) -> Image.Image:
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.polygon(points, fill=color)
    if blur:
        layer = layer.filter(ImageFilter.GaussianBlur(blur))
    return Image.alpha_composite(image.convert("RGBA"), layer)


def mist_layer(image: Image.Image, y: int, height: int, alpha: int = 70) -> Image.Image:
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.rectangle((0, y, W, y + height), fill=rgb(MIST, alpha))
    layer = layer.filter(ImageFilter.GaussianBlur(70))
    return Image.alpha_composite(image.convert("RGBA"), layer)


def moon(image: Image.Image, x: int, y: int, radius: int) -> Image.Image:
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    for step in range(8, 0, -1):
        r = radius + step * 30
        draw.ellipse((x - r, y - r, x + r, y + r), fill=(227, 235, 189, 5))
    draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=(238, 241, 205, 195))
    layer = layer.filter(ImageFilter.GaussianBlur(3))
    return Image.alpha_composite(image.convert("RGBA"), layer)


def add_pine(image: Image.Image) -> Image.Image:
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.line((0, 80, 280, 210, 520, 200, 760, 300), fill=(25, 55, 40, 235), width=18, joint="curve")
    draw.line((170, 150, 260, 60, 370, 30), fill=(25, 55, 40, 220), width=9)
    draw.line((350, 190, 470, 100, 600, 82), fill=(25, 55, 40, 220), width=8)
    draw.line((560, 250, 680, 160, 810, 150), fill=(25, 55, 40, 200), width=7)
    for x, y, length, angle in [
        (220, 105, 60, -65),
        (310, 80, 52, -40),
        (460, 150, 64, -70),
        (570, 120, 50, -45),
        (700, 190, 58, -68),
    ]:
        radians = math.radians(angle)
        draw.line((x, y, x + math.cos(radians) * length, y + math.sin(radians) * length), fill=(25, 55, 40, 190), width=4)
    layer = layer.filter(ImageFilter.GaussianBlur(0.4))
    return Image.alpha_composite(image.convert("RGBA"), layer)


def figure(image: Image.Image, x: int, y: int, scale: float, facing: int = 1) -> Image.Image:
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    head_r = 20 * scale
    head_y = y - 132 * scale
    draw.ellipse((x - head_r, head_y - head_r, x + head_r, head_y + head_r), fill=(18, 35, 27, 250))
    cloak = [
        (x - 30 * scale, y - 110 * scale),
        (x - 58 * scale, y - 20 * scale),
        (x - 84 * scale, y + 96 * scale),
        (x - 34 * scale, y + 122 * scale),
        (x + 18 * scale, y + 114 * scale),
        (x + 68 * scale, y + 90 * scale),
        (x + 40 * scale, y - 20 * scale),
        (x + 22 * scale, y - 108 * scale),
    ]
    draw.polygon(cloak, fill=(17, 35, 27, 252))
    draw.line((x - 5 * scale, y + 80 * scale, x - 35 * scale, y + 132 * scale), fill=(12, 26, 20, 255), width=max(4, int(12 * scale)))
    draw.line((x + 8 * scale, y + 82 * scale, x + 38 * scale, y + 132 * scale), fill=(12, 26, 20, 255), width=max(4, int(12 * scale)))
    draw.line(
        (x + 25 * scale, y - 10 * scale, x + 115 * scale, y - 155 * scale),
        fill=(162, 177, 151, 225),
        width=max(2, int(5 * scale)),
    )
    draw.line(
        (x + 12 * scale, y + 2 * scale, x + 56 * scale, y - 58 * scale),
        fill=(87, 112, 80, 255),
        width=max(3, int(9 * scale)),
    )
    scarf = [
        (x + 12 * scale * facing, y - 105 * scale),
        (x + 66 * scale * facing, y - 88 * scale),
        (x + 105 * scale * facing, y - 58 * scale),
        (x + 72 * scale * facing, y - 74 * scale),
        (x + 30 * scale * facing, y - 90 * scale),
    ]
    draw.polygon(scarf, fill=(148, 158, 104, 220))
    return Image.alpha_composite(image.convert("RGBA"), layer)


def title_text(draw: ImageDraw.ImageDraw, text: str, y: int, size: int, color: tuple[int, int, int, int], kai: bool = False) -> None:
    selected = font(size, kai=kai)
    width = draw.textlength(text, font=selected)
    draw.text(((W - width) / 2, y), text, font=selected, fill=color)


def subtitle(image: Image.Image, text: str, tag: str = "AI 漫剧样片 · 16:9") -> Image.Image:
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.rectangle((0, H - 280, W, H), fill=(16, 33, 25, 90))
    draw.text((W - 520, 54), tag, font=font(30), fill=(235, 241, 220, 165))
    selected = font(48)
    lines = text.split("\n")
    total_h = len(lines) * 66
    start_y = H - 115 - total_h
    for index, line in enumerate(lines):
        width = draw.textlength(line, font=selected)
        draw.text(
            ((W - width) / 2, start_y + index * 66),
            line,
            font=selected,
            fill=(248, 245, 226, 242),
            stroke_width=1,
            stroke_fill=(20, 35, 27, 140),
        )
    return Image.alpha_composite(image.convert("RGBA"), layer)


def base_landscape(accent: bool = False) -> Image.Image:
    image = gradient((W, H), (237, 246, 235), (204, 226, 208)).convert("RGBA")
    image = moon(image, 1800, 300, 120)
    image = mountain_layer(
        image,
        [
            (0, 780),
            (190, 690),
            (360, 720),
            (540, 610),
            (720, 680),
            (900, 600),
            (1100, 660),
            (1280, 570),
            (1450, 650),
            (1640, 580),
            (1830, 650),
            (2050, 570),
            (2300, 640),
            (2560, 590),
            (2560, 1080),
            (0, 1080),
        ],
        (111, 145, 119, 120),
        2,
    )
    image = mountain_layer(
        image,
        [
            (0, 920),
            (240, 800),
            (420, 850),
            (620, 720),
            (820, 810),
            (1020, 740),
            (1210, 820),
            (1420, 730),
            (1620, 810),
            (1830, 740),
            (2020, 830),
            (2260, 760),
            (2560, 820),
            (2560, 1080),
            (0, 1080),
        ],
        (54, 91, 70, 205),
        1,
    )
    image = mist_layer(image, 590, 160, 105)
    image = mist_layer(image, 760, 180, 90)
    image = mountain_layer(
        image,
        [
            (0, 1080),
            (0, 890),
            (160, 915),
            (280, 980),
            (410, 1080),
        ],
        (18, 41, 29, 240),
        0,
    )
    image = add_pine(image)
    image = vignette(image)
    image = grain(image)
    if accent:
        layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
        draw = ImageDraw.Draw(layer)
        draw.ellipse((1640, 130, 1970, 460), outline=(218, 225, 162, 25), width=4)
        image = Image.alpha_composite(image.convert("RGBA"), layer)
    return image


def scene_wide(scene: dict) -> Image.Image:
    image = base_landscape(True)
    image = figure(image, 2070, 900, 1.15, -1)
    return subtitle(image, scene["line"])


def scene_figure(scene: dict) -> Image.Image:
    image = base_landscape()
    image = figure(image, 1680, 1130, 2.4, -1)
    image = mist_layer(image, 940, 160, 48)
    return subtitle(image, scene["line"])


def scene_sword(scene: dict) -> Image.Image:
    image = gradient((W, H), (17, 37, 28), (7, 20, 15)).convert("RGBA")
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.line((560, 1300, 2090, 160), fill=(181, 203, 170, 230), width=18)
    draw.line((560, 1300, 2090, 160), fill=(238, 244, 216, 210), width=5)
    draw.polygon([(1570, 495), (1710, 440), (1810, 490), (1680, 555)], fill=(24, 46, 33, 245))
    draw.line((1570, 495, 1710, 440), fill=(177, 190, 145, 230), width=7)
    draw.ellipse((1600, 390, 1780, 500), fill=(233, 239, 204, 18))
    layer = layer.filter(ImageFilter.GaussianBlur(1.2))
    image = Image.alpha_composite(image, layer)
    image = vignette(image)
    image = grain(image)
    return subtitle(image, scene["line"])


def scene_slash(scene: dict) -> Image.Image:
    image = gradient((W, H), (16, 35, 27), (6, 18, 13)).convert("RGBA")
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    arc = []
    for step in range(80):
        angle = math.radians(210 + step * 2.1)
        radius_x = 980 + step * 4
        radius_y = 430 + step * 1.4
        arc.append((1280 + math.cos(angle) * radius_x, 600 + math.sin(angle) * radius_y))
    draw.line(arc, fill=(225, 238, 197, 220), width=17)
    draw.line(arc, fill=(246, 249, 220, 190), width=5)
    draw.line([(310, 1010), (2230, 390)], fill=(188, 214, 173, 100), width=3)
    random.seed(16)
    for _ in range(56):
        x = random.randint(760, 2050)
        y = random.randint(430, 840)
        r = random.randint(2, 8)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=(218, 230, 185, random.randint(40, 150)))
    layer = layer.filter(ImageFilter.GaussianBlur(1.4))
    image = Image.alpha_composite(image, layer)
    image = vignette(image)
    image = grain(image)
    return subtitle(image, scene["line"])


def scene_title(scene: dict) -> Image.Image:
    image = base_landscape()
    paper = Image.new("RGBA", image.size, (242, 248, 235, 170))
    image = Image.alpha_composite(image.convert("RGBA"), paper)
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    title_text(draw, TITLE_MAIN, 330, 168, (36, 67, 48, 240), True)
    title_text(draw, TITLE_SUB, 570, 100, (56, 88, 62, 235), True)
    draw.line((1080, 730, 1480, 730), fill=(99, 133, 91, 150), width=2)
    title_text(draw, "AI 漫剧样片 · 16:9", 790, 36, (91, 116, 87, 220))
    draw.rounded_rectangle((1170, 890, 1390, 962), radius=8, fill=(63, 109, 79, 210))
    draw.text((1210, 905), "青岚", font=font(38, kai=True), fill=(241, 245, 218, 245))
    image = Image.alpha_composite(image, layer)
    return image


def wrap_voice(scene: dict, wav_path: Path, ps1_path: Path) -> None:
    text_path = wav_path.with_suffix(".txt")
    text_path.write_text(scene["voice"], encoding="utf-8")
    ps1_path.write_text(
        f'''Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice = $s.GetInstalledVoices() | Where-Object {{ $_.VoiceInfo.Name -like '*Kangkang*' }} | Select-Object -First 1
if (-not $voice) {{ $voice = $s.GetInstalledVoices() | Where-Object {{ $_.VoiceInfo.Culture.Name -eq 'zh-CN' }} | Select-Object -First 1 }}
if ($voice) {{ $s.SelectVoice($voice.VoiceInfo.Name) }}
$s.Rate = -1
$s.Volume = 100
$s.SetOutputToWaveFile("{wav_path}")
$s.Speak([System.IO.File]::ReadAllText("{text_path}", [System.Text.Encoding]::UTF8))
$s.Dispose()
''',
        encoding="utf-8-sig",
    )
    subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", str(ps1_path)],
        check=True,
        capture_output=True,
    )


def wav_duration(path: Path) -> float:
    with wave.open(str(path), "rb") as handle:
        return handle.getnframes() / handle.getframerate()


def concat_voice(paths: list[Path], durations: list[float], output: Path, total: float) -> None:
    with wave.open(str(paths[0]), "rb") as first:
        params = first.getparams()
    silence = b"\x00\x00" * int(params.framerate * 0.45)
    written = 0.45
    with wave.open(str(output), "wb") as target:
        target.setnchannels(params.nchannels)
        target.setsampwidth(params.sampwidth)
        target.setframerate(params.framerate)
        target.writeframes(silence)
        for path, duration in zip(paths, durations):
            with wave.open(str(path), "rb") as source:
                target.writeframes(source.readframes(source.getnframes()))
            pad = max(0.0, duration - wav_duration(path) - 0.45)
            target.writeframes(b"\x00\x00" * int(params.framerate * pad))
            written += wav_duration(path) + 0.45 + pad
        remaining = total - written
        if remaining > 0:
            target.writeframes(b"\x00\x00" * int(params.framerate * remaining))


def make_music(path: Path, duration: float) -> None:
    sr = 22050
    total = int(duration * sr)
    buffer = [0.0] * total
    drone = [(73.42, 0.06), (110.0, 0.035), (146.83, 0.025)]
    for index in range(total):
        t = index / sr
        envelope = min(1.0, t / 3.0) * min(1.0, (duration - t) / 3.0)
        value = sum(math.sin(2 * math.pi * freq * t) * amp for freq, amp in drone)
        buffer[index] += value * envelope
    notes = [293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 329.63, 293.66]
    for beat in range(int(duration / 1.8)):
        freq = notes[beat % len(notes)]
        start = int(beat * 1.8 * sr)
        length = min(int(1.5 * sr), total - start)
        for index in range(length):
            t = index / sr
            envelope = math.exp(-t * 3.2) * min(1.0, t / 0.02)
            buffer[start + index] += math.sin(2 * math.pi * freq * t) * envelope * 0.04
    peak = max(1e-6, max(abs(value) for value in buffer))
    scale = 0.72 / peak
    with open(path, "wb") as handle:
        handle.write(b"RIFF")
        data_size = total * 2
        handle.write(struct.pack("<I", 36 + data_size))
        handle.write(b"WAVEfmt ")
        handle.write(struct.pack("<IHHIIHH", 16, 1, 1, sr, sr * 2, 2, 16))
        handle.write(b"data")
        handle.write(struct.pack("<I", data_size))
        for value in buffer:
            sample = int(max(-1.0, min(1.0, value * scale)) * 32767)
            handle.write(struct.pack("<h", sample))


def run(command: list[str]) -> None:
    subprocess.run(command, check=True)


def make_scene_video(frame: Path, output: Path, duration: float, motion: str) -> None:
    zoom = (
        f"min(1.0+0.0009*on,1.14)"
        if motion == "in"
        else f"max(1.14-0.0009*on,1.0)"
    )
    filter_graph = (
        f"scale={W}:{H},"
        f"zoompan=z='{zoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={OUT_W}x{OUT_H}:fps=30,"
        f"fade=t=in:st=0:d=0.45,fade=t=out:st={max(0.5, duration - 0.45):.2f}:d=0.45,"
        "format=yuv420p"
    )
    run(
        [
            FFMPEG,
            "-y",
            "-loop",
            "1",
            "-framerate",
            "30",
            "-i",
            str(frame),
            "-t",
            f"{duration:.3f}",
            "-vf",
            filter_graph,
            "-r",
            "30",
            "-an",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "18",
            str(output),
        ]
    )


def mark_documents() -> None:
    set_stage("script", "completed", "script.md")
    set_stage("storyboard", "completed", f"{len(SCENES)} shots")
    set_stage("characters", "completed", "characters.json")
    set_stage("scenes", "completed", "project.json")


def frame_paths() -> list[Path]:
    return [WORK / f"frame-{index + 1}.png" for index in range(len(SCENES))]


def durations_data() -> list[float]:
    path = WORK / "durations.json"
    if not path.exists():
        raise ValueError("请先执行配音阶段")
    return [float(value) for value in json.loads(path.read_text(encoding="utf-8"))]


def render_frames() -> list[Path]:
    set_stage("frames", "running")
    images = {
        "wide": scene_wide,
        "figure": scene_figure,
        "sword": scene_sword,
        "slash": scene_slash,
        "title": scene_title,
    }
    frames = frame_paths()
    for index, scene in enumerate(SCENES):
        image = images[scene["kind"]](scene)
        image.convert("RGB").save(frames[index], quality=95)
    set_stage("frames", "completed", f"{len(frames)} frames")
    return frames


def render_voice() -> list[float]:
    set_stage("voice", "running")
    voices: list[Path] = []
    durations: list[float] = []
    for index, scene in enumerate(SCENES):
        voice = WORK / f"voice-{index + 1}.wav"
        wrap_voice(scene, voice, WORK / f"voice-{index + 1}.ps1")
        voices.append(voice)
        durations.append(max(4.0 if scene["kind"] == "title" else 5.2, wav_duration(voice) + 1.2))
    (WORK / "durations.json").write_text(json.dumps(durations), encoding="utf-8")
    concat_voice(voices, durations, WORK / "voice-full.wav", sum(durations))
    set_stage("voice", "completed", f"{len(voices)} voice tracks")
    return durations


def render_music() -> float:
    set_stage("music", "running")
    total = sum(durations_data())
    make_music(WORK / "music.wav", total + 0.5)
    set_stage("music", "completed", f"{round(total + 0.5, 1)}s")
    return total


def render_clips() -> list[Path]:
    set_stage("clips", "running")
    durations = durations_data()
    frames = frame_paths()
    if not all(frame.exists() for frame in frames):
        raise ValueError("请先执行画面阶段")
    if len(durations) != len(SCENES):
        raise ValueError("配音时长与镜头数量不一致，请重新执行配音")
    scene_files: list[Path] = []
    for index, (frame, duration, scene) in enumerate(zip(frames, durations, SCENES)):
        output = WORK / f"scene-{index + 1}.mp4"
        make_scene_video(frame, output, duration, scene["motion"])
        scene_files.append(output)
    concat_list = WORK / "scenes.txt"
    concat_list.write_text(
        "".join(f"file '{path.as_posix()}'\n" for path in scene_files),
        encoding="utf-8",
    )
    run(
        [
            FFMPEG,
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_list),
            "-c",
            "copy",
            str(WORK / "silent.mp4"),
        ]
    )
    set_stage("clips", "completed", f"{len(scene_files)} clips")
    return scene_files


def assemble() -> Path:
    set_stage("assembly", "running")
    durations = durations_data()
    total = sum(durations)
    silent = WORK / "silent.mp4"
    voice_full = WORK / "voice-full.wav"
    music = WORK / "music.wav"
    if not silent.exists():
        raise ValueError("请先执行镜头阶段")
    if not voice_full.exists() or not music.exists():
        raise ValueError("请先执行配音和配乐阶段")
    output_dir = PROJECT / "output"
    output_dir.mkdir(parents=True, exist_ok=True)
    output = output_dir / str(PROJECT_DATA.get("outputName") or "青岚一剑入梦-16x9.mp4")
    run(
        [
            FFMPEG,
            "-y",
            "-i",
            str(silent),
            "-i",
            str(voice_full),
            "-i",
            str(music),
            "-filter_complex",
            f"[1:a]apad=pad_dur=5[a1];"
            f"[2:a]volume=0.14,afade=t=out:st={max(0.5, total - 1.2):.2f}:d=1.2,apad=pad_dur=5[m];"
            "[a1][m]amix=inputs=2:duration=longest:normalize=0[a]",
            "-map",
            "0:v",
            "-map",
            "[a]",
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-movflags",
            "+faststart",
            "-shortest",
            str(output),
        ]
    )
    poster = output_dir / f"{TITLE_MAIN}{TITLE_SUB}-封面.png"
    Image.open(frame_paths()[-1]).convert("RGB").save(poster)
    info = {
        "title": PROJECT_DATA.get("title", f"{TITLE_MAIN} · {TITLE_SUB}"),
        "ratio": "16:9",
        "resolution": "1920x1080",
        "durationSeconds": round(total, 1),
        "shots": [
            {
                "index": index + 1,
                "kind": scene["kind"],
                "line": scene["line"].replace("\n", ""),
                "seconds": round(duration, 1),
            }
            for index, (scene, duration) in enumerate(zip(SCENES, durations))
        ],
    }
    (PROJECT / "样片信息.json").write_text(
        json.dumps(info, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    set_stage("assembly", "completed", output.name)
    return output


def check_output(output: Path) -> None:
    set_stage("qc", "running")
    probe = subprocess.run(
        [
            FFPROBE,
            "-v",
            "error",
            "-show_entries",
            "format=duration,size",
            "-show_entries",
            "stream=codec_name,width,height",
            "-of",
            "json",
            str(output),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    qc = json.loads(probe.stdout)
    stream = (qc.get("streams") or [{}])[0]
    ok = stream.get("width") == 1920 and stream.get("height") == 1080 and float(qc["format"]["duration"]) > 5
    qc["ok"] = ok
    (PROJECT / "qc.json").write_text(json.dumps(qc, ensure_ascii=False, indent=2), encoding="utf-8")
    set_stage("qc", "completed" if ok else "failed", "1920x1080" if ok else "分辨率检查失败")
    if not ok:
        raise ValueError("QC 未通过：成片不是 1920×1080 或时长异常")


def output_file() -> Path:
    output_dir = PROJECT / "output"
    return output_dir / str(PROJECT_DATA.get("outputName") or "青岚一剑入梦-16x9.mp4")


def main() -> None:
    project_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PROJECT
    stage = sys.argv[2] if len(sys.argv) > 2 else "all"
    load_project(project_dir)
    PROJECT.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(parents=True, exist_ok=True)
    mark_documents()
    if stage == "script":
        set_stage("script", "completed", "script.md")
    elif stage == "storyboard":
        set_stage("storyboard", "completed", f"{len(SCENES)} shots")
    elif stage == "characters":
        set_stage("characters", "completed", "characters.json")
    elif stage == "scenes":
        set_stage("scenes", "completed", "project.json")
    elif stage == "frames":
        render_frames()
    elif stage == "voice":
        render_voice()
    elif stage == "music":
        render_music()
    elif stage == "clips":
        render_clips()
    elif stage == "assembly":
        assemble()
    elif stage == "qc":
        check_output(output_file())
        set_stage("done", "completed", output_file().name)
    elif stage == "all":
        render_frames()
        render_voice()
        render_music()
        render_clips()
        output = assemble()
        check_output(output)
        set_stage("done", "completed", output.name)
    else:
        raise ValueError(f"未知阶段：{stage}")
    print(json.dumps({"stage": stage, "project": str(PROJECT)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
