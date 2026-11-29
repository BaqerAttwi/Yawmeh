"""Render recorded guide timelines, posters, and optional captions with FFmpeg."""

import json
import re
import subprocess
import sys
from pathlib import Path


def stamp(ms):
    seconds, millis = divmod(ms, 1000)
    minutes, seconds = divmod(seconds, 60)
    hours, minutes = divmod(minutes, 60)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d}.{millis:03d}"


def ffmpeg(executable, *args):
    result = subprocess.run(
        [executable, "-nostdin", "-hide_banner", *map(str, args)],
        capture_output=True, text=True,
    )
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stderr


def render(executable, timeline_path, dest):
    timeline = json.loads(timeline_path.read_text(encoding="utf-8"))
    start, end = timeline["start"], timeline["end"]
    assert 1000 < end - start < 59000
    stem = dest / timeline["output"]
    video = Path(str(stem) + ".mp4")
    ffmpeg(executable, "-y", "-ss", start / 1000, "-i", timeline["raw"], "-t", (end - start) / 1000,
           "-an", "-vf", "fps=15", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "fast",
           "-crf", "24", "-movflags", "+faststart", video)
    if stem.name.startswith("receipt."):
        # The second caption covers the split review with both category groups visible.
        review = timeline["cues"][1]
        review_frame = (review["start"] + 0.4 * (review["end"] - review["start"]) - start) / 1000
        poster_source = ["-ss", review_frame, "-i", video, "-frames:v", "1"]
    else:
        poster_source = ["-i", timeline_path.with_suffix(".png")]
    ffmpeg(executable, "-y", *poster_source, "-c:v", "libwebp", "-quality", "76", Path(str(stem) + ".webp"))
    cues = [
        f"{stamp(cue['start'] - start)} --> {stamp(cue['end'] - start)}\n{cue['text']}\n"
        for cue in timeline["cues"]
    ]
    Path(str(stem) + ".vtt").write_text("WEBVTT\n\n" + "\n".join(cues), encoding="utf-8")
    probe = ffmpeg(executable, "-i", video, "-map", "0:v:0", "-f", "null", "-")
    match = re.search(r"Duration: 00:(\d\d):(\d\d\.\d+)", probe)
    duration = int(match[1]) * 60 + float(match[2])
    assert 1 < duration < 60
    assert abs(duration - (end - start) / 1000) < 0.5
    print(f"{video.name} {duration:.1f}s {video.stat().st_size / 1024:.0f} KiB")


if __name__ == "__main__":
    output = Path("client/public/guides")
    output.mkdir(parents=True, exist_ok=True)
    timelines = sorted(Path("test-results/current-guides").glob("*.json"))
    assert len(timelines) == 10
    for path in timelines:
        render(sys.argv[1], path, output)
