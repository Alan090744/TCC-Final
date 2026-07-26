"""Helpers for keeping uploaded lesson videos browser friendly."""

from __future__ import annotations

import os
import subprocess
from pathlib import Path, PurePosixPath

from django.core.files.storage import default_storage

from .models import Lesson


def video_needs_transcode(path: Path) -> bool:
    """Return true for uploads that are likely unsupported by HTML5 video."""
    suffix = path.suffix.lower()

    if suffix != ".mp4":
        return True

    try:
        with path.open("rb") as file:
            data = file.read(8 * 1024 * 1024)
    except OSError:
        return False

    if b"hvc1" in data or b"hev1" in data or b"av01" in data or b"vp09" in data:
        return True

    return b"avc1" not in data


def transcode_lesson_video(lesson: Lesson, force: bool = False) -> bool:
    """Transcode a lesson upload to H.264/AAC MP4 and update its file path."""
    if not lesson.video_file:
        return False

    input_path = Path(lesson.video_file.path)
    if not input_path.exists() or (not force and not video_needs_transcode(input_path)):
        return False

    try:
        import imageio_ffmpeg
    except ImportError as error:
        raise RuntimeError("Instale imageio-ffmpeg para converter vídeos enviados.") from error

    output_path = input_path.with_name(f"{input_path.stem}_web.mp4")
    temp_path = input_path.with_name(f"{input_path.stem}_transcoding.mp4")
    command = [
        imageio_ffmpeg.get_ffmpeg_exe(),
        "-y",
        "-i",
        str(input_path),
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-vf",
        "scale='min(1280,iw)':-2,fps=30",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "23",
        "-profile:v",
        "main",
        "-level:v",
        "4.0",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        str(temp_path),
    ]

    result = subprocess.run(
        command,
        capture_output=True,
        text=True,
        timeout=600,
        check=False,
    )

    if result.returncode != 0:
        temp_path.unlink(missing_ok=True)
        raise RuntimeError(result.stderr.strip() or "Não foi possível converter o vídeo.")

    os.replace(temp_path, output_path)

    old_name = lesson.video_file.name
    new_name = str(PurePosixPath(old_name).with_name(output_path.name))
    lesson.video_file.name = new_name
    lesson.save(update_fields=("video_file", "updated_at"))

    if input_path != output_path:
        default_storage.delete(old_name)

    return True
