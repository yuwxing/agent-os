# -*- coding: utf-8 -*-
from __future__ import annotations

import json
import math
import os
import struct
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

CITY = "汕头"
LAT = 23.3541
LON = 116.6819
CITY_COORDS = {
    "北京": (39.9042, 116.4074),
    "上海": (31.2304, 121.4737),
    "广州": (23.1291, 113.2644),
    "深圳": (22.5431, 114.0579),
    "汕头": (23.3541, 116.6819),
    "杭州": (30.2741, 120.1551),
    "南京": (32.0603, 118.7969),
    "苏州": (31.2989, 120.5853),
    "成都": (30.5728, 104.0668),
    "重庆": (29.5630, 106.5516),
    "武汉": (30.5928, 114.3055),
    "西安": (34.3416, 108.9398),
    "天津": (39.3434, 117.3616),
    "厦门": (24.4798, 118.0894),
    "青岛": (36.0671, 120.3826),
    "长沙": (28.2282, 112.9388),
    "郑州": (34.7466, 113.6254),
    "昆明": (25.0389, 102.7183),
    "福州": (26.0745, 119.2965),
    "海口": (20.0440, 110.1999),
    "香港": (22.3193, 114.1694),
    "澳门": (22.1987, 113.5439),
    "台北": (25.0330, 121.5654),
}
W, H = 1080, 1920
OUTPUT_DIR = Path(__file__).resolve().parent
FONT_REGULAR = "C:/Windows/Fonts/msyh.ttc"
FONT_BOLD = "C:/Windows/Fonts/msyhbd.ttc"
FFMPEG = "ffmpeg"
FFPROBE = "ffprobe"


def fetch_json(url: str) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": "Agent OS/0.1 weather video"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def built_in_coords(city: str) -> tuple[float, float] | None:
    key = city.strip()
    if key in CITY_COORDS:
        return CITY_COORDS[key]
    for suffix in ("特别行政区", "自治州", "地区", "市"):
        if key.endswith(suffix) and key[: -len(suffix)] in CITY_COORDS:
            return CITY_COORDS[key[: -len(suffix)]]
    return None


def weather_text(code: int) -> tuple[str, str]:
    mapping = {
        0: ("晴", "sun"),
        1: ("晴间多云", "suncloud"),
        2: ("多云", "suncloud"),
        3: ("阴", "cloud"),
        45: ("雾", "fog"),
        48: ("雾凇", "fog"),
        51: ("小毛毛雨", "rain"),
        53: ("毛毛雨", "rain"),
        55: ("强毛毛雨", "rain"),
        61: ("小雨", "rain"),
        63: ("中雨", "rain"),
        65: ("大雨", "rain"),
        71: ("小雪", "snow"),
        73: ("中雪", "snow"),
        75: ("大雪", "snow"),
        80: ("阵雨", "rain"),
        81: ("强阵雨", "rain"),
        82: ("暴雨", "rain"),
        95: ("雷阵雨", "storm"),
        96: ("雷阵雨伴冰雹", "storm"),
        99: ("强雷暴伴冰雹", "storm"),
    }
    return mapping.get(code, ("多云", "suncloud"))


def wind_text(degrees: float) -> str:
    directions = ["北风", "东北风", "东风", "东南风", "南风", "西南风", "西风", "西北风"]
    index = int(((degrees % 360) + 22.5) // 45) % 8
    return directions[index]


def aqi_text(value: int) -> tuple[str, tuple[int, int, int]]:
    if value <= 50:
        return "优", (34, 197, 94)
    if value <= 100:
        return "良", (132, 204, 22)
    if value <= 150:
        return "轻度污染", (245, 158, 11)
    if value <= 200:
        return "中度污染", (249, 115, 22)
    if value <= 300:
        return "重度污染", (239, 68, 68)
    return "严重污染", (127, 29, 29)


def gradient(w: int, h: int, top: tuple[int, int, int], bottom: tuple[int, int, int]) -> Image.Image:
    image = Image.new("RGB", (w, h))
    draw = ImageDraw.Draw(image)
    for y in range(h):
        t = y / max(1, h - 1)
        color = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        draw.line([(0, y), (w, y)], fill=color)
    return image


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    path = FONT_BOLD if bold and os.path.exists(FONT_BOLD) else FONT_REGULAR
    return ImageFont.truetype(path, size)


def draw_center(draw: ImageDraw.ImageDraw, text: str, y: int, size: int, fill: str, bold: bool = False):
    fnt = font(size, bold)
    box = draw.textbbox((0, 0), text, font=fnt)
    x = (W - (box[2] - box[0])) / 2
    draw.text((x, y), text, font=fnt, fill=fill)


def rounded_card(image: Image.Image, box: tuple[int, int, int, int], fill=(255, 255, 255, 190), radius=36):
    overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    draw.rounded_rectangle(box, radius=radius, fill=fill)
    image.alpha_composite(overlay)


def draw_sun(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int, color=(255, 196, 64)):
    for i in range(12):
        angle = math.radians(i * 30)
        x1 = cx + math.cos(angle) * (r + 18)
        y1 = cy + math.sin(angle) * (r + 18)
        x2 = cx + math.cos(angle) * (r + 40)
        y2 = cy + math.sin(angle) * (r + 40)
        draw.line([(x1, y1), (x2, y2)], fill=color, width=8)
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=color)


def draw_cloud(draw: ImageDraw.ImageDraw, cx: int, cy: int, scale: float = 1.0, color=(255, 255, 255)):
    r = int(80 * scale)
    draw.ellipse((cx - r * 1.8, cy - r * 0.5, cx - r * 0.4, cy + r * 1.0), fill=color)
    draw.ellipse((cx - r * 0.8, cy - r * 1.1, cx + r * 0.8, cy + r * 0.7), fill=color)
    draw.ellipse((cx + r * 0.1, cy - r * 0.5, cx + r * 1.6, cy + r * 1.0), fill=color)
    draw.rounded_rectangle((cx - r * 1.8, cy + r * 0.2, cx + r * 1.6, cy + r * 1.1), radius=r // 2, fill=color)


def draw_rain(draw: ImageDraw.ImageDraw, cx: int, cy: int):
    draw_cloud(draw, cx, cy, 1.0, (255, 255, 255))
    for i in range(4):
        x = cx - 80 + i * 55
        draw.line([(x, cy + 95), (x - 16, cy + 155)], fill=(59, 130, 246), width=9)


def draw_umbrella(draw: ImageDraw.ImageDraw, cx: int, cy: int):
    draw.pieslice((cx - 90, cy - 80, cx + 90, cy + 80), 180, 360, fill=(59, 130, 246))
    draw.rectangle((cx - 4, cy, cx + 4, cy + 80), fill=(30, 64, 175))
    draw.arc((cx - 4, cy + 50, cx + 40, cy + 95), 0, 180, fill=(30, 64, 175), width=7)


def slide_base(index: int, title: str, subtitle: str = "") -> tuple[Image.Image, ImageDraw.ImageDraw]:
    top = (232, 247, 255)
    bottom = (170, 216, 255)
    image = gradient(W, H, top, bottom).convert("RGBA")
    draw = ImageDraw.Draw(image)
    # decorative circles
    for cx, cy, r, color in [
        (80, 200, 180, (255, 255, 255, 70)),
        (980, 420, 240, (255, 255, 255, 55)),
        (920, 1680, 260, (255, 255, 255, 45)),
        (120, 1500, 200, (255, 255, 255, 50)),
    ]:
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=color)
    draw_center(draw, "今日天气早知道", 90, 44, "#2563eb", True)
    draw_center(draw, CITY, 150, 34, "#1e3a8a")
    draw_center(draw, title, 300, 78, "#0f172a", True)
    if subtitle:
        draw_center(draw, subtitle, 410, 38, "#475569")
    return image, draw


def make_slides(data: dict, output_dir: Path) -> list[Path]:
    current = data["current"]
    daily = data["daily"]
    temp = current["temperature_2m"]
    high = daily["temperature_2m_max"][0]
    low = daily["temperature_2m_min"][0]
    feels = current["apparent_temperature"]
    humidity = current["relative_humidity_2m"]
    wind = current["wind_speed_10m"]
    wind_dir = wind_text(current["wind_direction_10m"])
    code = int(current["weather_code"])
    desc, icon_kind = weather_text(code)
    rain = daily["precipitation_probability_max"][0]
    aqi = data["air"]["current"]["us_aqi"]
    aqi_label, aqi_color = aqi_text(aqi)
    today = date.fromisoformat(daily["time"][0])
    weekdays = ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"]
    date_label = f"{today.year}年{today.month}月{today.day}日 {weekdays[today.weekday()]}"
    paths: list[Path] = []

    # Slide 1
    image, draw = slide_base(1, f"{CITY}今日天气", date_label)
    draw_sun(draw, 430, 700, 100)
    draw_cloud(draw, 640, 760, 1.2)
    rounded_card(image, (120, 980, 960, 1320))
    draw_center(draw, f"{desc}  {temp:.1f}°C", 1060, 58, "#2563eb", True)
    draw_center(draw, f"最高 {high:.1f}°C  ·  最低 {low:.1f}°C", 1170, 36, "#475569")
    draw_center(draw, "WE-AIGO · 每日天气", 1770, 28, "#64748b")
    path = output_dir / "slide-1.png"
    image.convert("RGB").save(path)
    paths.append(path)

    # Slide 2
    image, draw = slide_base(2, "今日天气", "天气、温度一眼看清")
    if icon_kind == "rain":
        draw_rain(draw, 540, 650)
    elif icon_kind == "cloud":
        draw_cloud(draw, 540, 680, 1.8)
    else:
        draw_sun(draw, 400, 620, 90)
        draw_cloud(draw, 650, 700, 1.2)
    draw_center(draw, desc, 900, 82, "#0f172a", True)
    cards = [
        ("当前", f"{temp:.1f}°"),
        ("最高", f"{high:.1f}°"),
        ("最低", f"{low:.1f}°"),
    ]
    for i, (label, value) in enumerate(cards):
        x0 = 100 + i * 300
        rounded_card(image, (x0, 1080, x0 + 280, 1400))
        label_box = draw.textbbox((0, 0), label, font=font(34))
        draw.text(((x0 + 140) - (label_box[2] - label_box[0]) / 2, 1130), label, font=font(34), fill="#64748b")
        value_box = draw.textbbox((0, 0), value, font=font(72, True))
        draw.text(((x0 + 140) - (value_box[2] - value_box[0]) / 2, 1200), value, font=font(72, True), fill="#2563eb")
    draw_center(draw, "今天出门前，先看一眼天气", 1600, 30, "#475569")
    path = output_dir / "slide-2.png"
    image.convert("RGB").save(path)
    paths.append(path)

    # Slide 3
    image, draw = slide_base(3, "体感与风力", "别只看温度，体感和风也很重要")
    rows = [
        ("体感温度", f"{feels:.1f}°C"),
        ("湿度", f"{humidity}%"),
        ("风力风向", f"{wind_dir} {wind:.1f} km/h"),
    ]
    for i, (label, value) in enumerate(rows):
        y0 = 620 + i * 280
        rounded_card(image, (120, y0, 960, y0 + 230))
        draw.text((180, y0 + 45), label, font=font(38), fill="#64748b")
        draw.text((180, y0 + 110), value, font=font(58, True), fill="#0f172a")
    draw_umbrella(draw, 850, 1500)
    draw_center(draw, "早晚偏凉，注意温差", 1600, 32, "#475569")
    path = output_dir / "slide-3.png"
    image.convert("RGB").save(path)
    paths.append(path)

    # Slide 4
    image, draw = slide_base(4, "空气与降水", "空气质量和降水概率")
    rounded_card(image, (120, 600, 960, 960))
    draw.text((180, 650), "空气质量", font=font(38), fill="#64748b")
    draw.ellipse((720, 650, 900, 830), fill=aqi_color)
    box = draw.textbbox((0, 0), str(aqi), font=font(44, True))
    draw.text((810 - (box[2] - box[0]) / 2, 700), str(aqi), font=font(44, True), fill="white")
    draw.text((180, 740), aqi_label, font=font(72, True), fill="#0f172a")
    draw.text((180, 850), f"PM2.5 {data['air']['current']['pm2_5']:.1f} μg/m³", font=font(32), fill="#475569")

    rounded_card(image, (120, 1040, 960, 1400))
    draw.text((180, 1090), "降水概率", font=font(38), fill="#64748b")
    draw.text((180, 1160), f"{rain}%", font=font(86, True), fill="#2563eb")
    draw_umbrella(draw, 820, 1230)
    draw_center(draw, "降水概率高，出门记得带伞", 1520, 34, "#b45309", True)
    path = output_dir / "slide-4.png"
    image.convert("RGB").save(path)
    paths.append(path)

    # Slide 5
    image, draw = slide_base(5, "穿衣与出行", "给你的今日小提示")
    tips = [
        "早晚偏凉，建议穿薄外套",
        "降水概率高，随身带伞",
        "路面可能湿滑，出行注意安全",
        "体感舒适，适合室内活动",
    ]
    for i, tip in enumerate(tips):
        y0 = 620 + i * 220
        rounded_card(image, (120, y0, 960, y0 + 170))
        draw.ellipse((170, y0 + 55, 220, y0 + 105), fill="#2563eb")
        draw.text((250, y0 + 50), tip, font=font(38), fill="#0f172a")
    path = output_dir / "slide-5.png"
    image.convert("RGB").save(path)
    paths.append(path)

    # Slide 6
    image, draw = slide_base(6, "关注我，每天看天气", "每天一分钟，天气早知道")
    draw_sun(draw, 400, 900, 100)
    draw_cloud(draw, 650, 960, 1.3)
    rounded_card(image, (160, 1200, 920, 1520))
    draw_center(draw, CITY, 1260, 54, "#0f172a", True)
    draw_center(draw, date_label, 1350, 30, "#475569")
    draw_center(draw, "明天见", 1420, 32, "#2563eb", True)
    path = output_dir / "slide-6.png"
    image.convert("RGB").save(path)
    paths.append(path)

    return paths


def make_music(path: Path, duration: float = 40.0) -> None:
    sr = 22050
    total = int(sr * duration)
    buf = [0.0] * total
    chords = [
        (261.63, 329.63, 392.00),
        (196.00, 246.94, 293.66),
        (220.00, 261.63, 329.63),
        (174.61, 220.00, 261.63),
    ]
    chord_len = duration / 8
    for start in range(8):
        chord = chords[start % len(chords)]
        t0 = int(start * chord_len * sr)
        n = int(chord_len * sr)
        for i in range(n):
            t = i / sr
            env = min(1.0, t / 1.2) * min(1.0, (chord_len - t) / 1.2)
            value = sum(math.sin(2 * math.pi * f * t) for f in chord) / 3
            value += math.sin(2 * math.pi * chord[0] / 2 * t) * 0.25
            idx = t0 + i
            if idx < total:
                buf[idx] += value * env * 0.09
    # light arpeggio
    arp_notes = [523.25, 659.25, 783.99, 659.25, 587.33, 493.88, 523.25, 392.00]
    for beat in range(int(duration / 0.75)):
        freq = arp_notes[beat % len(arp_notes)]
        t0 = int(beat * 0.75 * sr)
        n = min(int(0.6 * sr), total - t0)
        for i in range(n):
            t = i / sr
            env = math.exp(-t * 6) * min(1.0, t / 0.01)
            idx = t0 + i
            buf[idx] += math.sin(2 * math.pi * freq * t) * env * 0.035
    peak = max(1e-6, max(abs(x) for x in buf))
    scale = 0.8 / peak
    with open(path, "wb") as handle:
        handle.write(b"RIFF")
        data_size = total * 2
        handle.write(struct.pack("<I", 36 + data_size))
        handle.write(b"WAVEfmt ")
        handle.write(struct.pack("<IHHIIHH", 16, 1, 1, sr, sr * 2, 2, 16))
        handle.write(b"data")
        handle.write(struct.pack("<I", data_size))
        for value in buf:
            sample = int(max(-1.0, min(1.0, value * scale)) * 32767)
            handle.write(struct.pack("<h", sample))


def make_voice(text: str, text_path: Path, wav_path: Path, ps1_path: Path) -> None:
    text_path.write_text(text, encoding="utf-8")
    ps1_path.write_text(
        f'''Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice = $s.GetInstalledVoices() | Where-Object {{ $_.VoiceInfo.Culture.Name -eq 'zh-CN' }} | Select-Object -First 1
if ($voice) {{ $s.SelectVoice($voice.VoiceInfo.Name) }}
$s.Rate = 0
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


def probe_duration(path: Path) -> float:
    result = subprocess.run(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        check=True,
        capture_output=True,
        text=True,
    )
    return float(result.stdout.strip())


def main() -> None:
    global CITY, LAT, LON
    request = {}
    if len(sys.argv) > 1:
        request = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    CITY = str(request.get("city") or CITY).strip() or CITY
    if request.get("lat") is not None and request.get("lon") is not None:
        LAT = float(request["lat"])
        LON = float(request["lon"])
    else:
        coords = built_in_coords(CITY)
        if coords is not None:
            LAT, LON = coords
        else:
            geo_url = (
                "https://geocoding-api.open-meteo.com/v1/search?name="
                + urllib.parse.quote(CITY)
                + "&count=1&language=zh&format=json"
            )
            geo = fetch_json(geo_url)
            results = geo.get("results") or []
            if not results:
                raise ValueError("找不到城市：" + CITY)
            LAT = float(results[0]["latitude"])
            LON = float(results[0]["longitude"])

    output = Path(request.get("output") or (OUTPUT_DIR / f"weather-{CITY}-{date.today().strftime('%Y%m%d')}.mp4"))
    output.parent.mkdir(parents=True, exist_ok=True)
    work = output.parent / "weather-video-work"
    work.mkdir(parents=True, exist_ok=True)
    weather_url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={LAT}&longitude={LON}"
        "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,"
        "wind_speed_10m,wind_direction_10m"
        "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max"
        "&timezone=Asia%2FShanghai&forecast_days=1"
    )
    air_url = (
        f"https://air-quality-api.open-meteo.com/v1/air-quality?latitude={LAT}&longitude={LON}"
        "&current=us_aqi,pm2_5&timezone=Asia%2FShanghai"
    )
    data = fetch_json(weather_url)
    data["air"] = fetch_json(air_url)
    (work / "weather.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    slides = make_slides(data, work)
    current = data["current"]
    daily = data["daily"]
    desc, _ = weather_text(int(current["weather_code"]))
    aqi = data["air"]["current"]["us_aqi"]
    aqi_label, _ = aqi_text(aqi)
    wind_dir = wind_text(current["wind_direction_10m"])
    today = date.fromisoformat(daily["time"][0])
    weekdays = ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"]
    date_label = f"{today.month}月{today.day}日，{weekdays[today.weekday()]}"
    text = (
        f"早上好，来看{CITY}今天的天气。今天是{date_label}。"
        f"今天{CITY}{desc}，当前气温{current['temperature_2m']:.1f}度，"
        f"最高{daily['temperature_2m_max'][0]:.1f}度，最低{daily['temperature_2m_min'][0]:.1f}度。"
        f"体感温度{current['apparent_temperature']:.1f}度，湿度{current['relative_humidity_2m']}%，"
        f"{wind_dir}{current['wind_speed_10m']:.1f}公里每小时。"
        f"空气质量{aqi_label}，降水概率{daily['precipitation_probability_max'][0]}%，出门记得带伞。"
        "早晚偏凉，建议穿薄外套。关注我，每天一分钟，天气早知道。我们明天见。"
    )
    voice = work / "voice.wav"
    music = work / "music.wav"
    make_voice(text, work / "voice.txt", voice, work / "voice.ps1")
    make_music(music, 40.0)
    voice_duration = probe_duration(voice)
    total = max(30.0, voice_duration + 1.2)
    fade = 0.5
    slide_d = (total + 5 * fade) / 6

    inputs = []
    for slide in slides:
        inputs += ["-loop", "1", "-t", f"{slide_d + 0.5:.3f}", "-i", str(slide)]
    inputs += ["-i", str(voice)]
    inputs += ["-stream_loop", "-1", "-i", str(music)]

    filters = []
    for i in range(6):
        filters.append(f"[{i}:v]scale={W}:{H},setsar=1,format=yuv420p[v{i}]")
    previous = "v0"
    for i in range(1, 6):
        offset = i * (slide_d - fade)
        out = f"x{i}"
        filters.append(f"[{previous}][v{i}]xfade=transition=fade:duration={fade}:offset={offset:.3f}[{out}]")
        previous = out
    filters.append("[6:a]apad[voice]")
    filters.append("[7:a]volume=0.16[music]")
    filters.append(
        f"[voice][music]amix=inputs=2:duration=longest:dropout_transition=2,atrim=0:{total:.3f},"
        f"afade=t=out:st={max(0, total - 2):.3f}:d=2[a]"
    )
    filters.append(f"[{previous}]format=yuv420p[v]")
    filter_complex = ";".join(filters)
    cmd = [
        FFMPEG, "-y", *inputs, "-filter_complex", filter_complex,
        "-map", "[v]", "-map", "[a]", "-t", f"{total:.3f}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-r", "30",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(output),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    print(str(output))
    print(f"voice={voice_duration:.2f}s total={total:.2f}s")


if __name__ == "__main__":
    main()
