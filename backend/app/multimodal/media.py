"""Validation and normalisation of uploaded images and audio.

Everything here works from the bytes, never the filename or the declared
content type:

* images must carry a JPEG, PNG or WebP signature AND decode with Pillow;
  dimensions and pixel count are bounded (decompression-bomb guard);
* images are re-encoded to JPEG after EXIF orientation is applied, which
  also strips metadata (GPS location, device serials) before anything is
  sent to a model;
* audio must be WAV/PCM, WebM, Ogg or MP4/M4A by signature; WAV duration is
  checked from its header.

Nothing is written to disk. Raw bytes live only for the duration of the
request.
"""
from __future__ import annotations

import hashlib
import io
import struct
from dataclasses import dataclass, field
from typing import List, Optional

from PIL import Image, ImageOps, UnidentifiedImageError

from ..config import (
    AUDIO_MAX_BYTES,
    AUDIO_MAX_SECONDS,
    IMAGE_MAX_BYTES,
    IMAGE_MAX_PIXELS,
    IMAGE_MIN_SIDE,
    IMAGE_PROCESS_MAX_SIDE,
)


class MediaError(ValueError):
    """Invalid upload. ``status`` is the HTTP status the API should return."""

    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


# ------------------------------------------------------------------ images

def sniff_image(data: bytes) -> Optional[str]:
    """Return 'jpeg' | 'png' | 'webp' from the file signature, else None."""
    if data[:3] == b"\xff\xd8\xff":
        return "jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


@dataclass
class PreparedImage:
    jpeg: bytes
    width: int
    height: int
    source_format: str
    original_bytes: int
    sha256: str
    warnings: List[str] = field(default_factory=list)
    sharpness: Optional[float] = None


def _sharpness(img: Image.Image) -> Optional[float]:
    """Variance of a Laplacian on a small greyscale copy. Low values mean a
    blurry photo. Used only to warn the user; never to reject."""
    try:
        import numpy as np

        g = img.convert("L")
        g.thumbnail((640, 640))
        a = np.asarray(g, dtype=np.float32)
        if a.shape[0] < 3 or a.shape[1] < 3:
            return None
        lap = (
            -4 * a[1:-1, 1:-1]
            + a[:-2, 1:-1]
            + a[2:, 1:-1]
            + a[1:-1, :-2]
            + a[1:-1, 2:]
        )
        return float(lap.var())
    except Exception:  # numpy missing or odd image: no warning
        return None


BLUR_THRESHOLD = 60.0


def prepare_image(data: bytes) -> PreparedImage:
    if not data:
        raise MediaError("The image is empty.", 400)
    if len(data) > IMAGE_MAX_BYTES:
        raise MediaError(
            f"The image is larger than {IMAGE_MAX_BYTES // (1024 * 1024)} MB. Please upload a smaller photo.", 413
        )
    kind = sniff_image(data)
    if kind is None:
        raise MediaError("Unsupported image. Upload a JPEG, PNG or WebP photo.", 415)

    Image.MAX_IMAGE_PIXELS = IMAGE_MAX_PIXELS
    try:
        with Image.open(io.BytesIO(data)) as probe:
            w, h = probe.size
            if w * h > IMAGE_MAX_PIXELS:
                raise MediaError("The image has too many pixels to process safely.", 413)
            probe.verify()  # structural check; the object is unusable afterwards
        img = Image.open(io.BytesIO(data))
        img.load()
    except MediaError:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError, ValueError):
        raise MediaError("The file is not a readable image.", 415)

    if min(img.size) < IMAGE_MIN_SIDE:
        raise MediaError("The image is too small to read.", 400)

    img = ImageOps.exif_transpose(img)
    if img.mode not in ("RGB", "L"):
        background = Image.new("RGB", img.size, "white")
        rgba = img.convert("RGBA")
        background.paste(rgba, mask=rgba.split()[-1])
        img = background
    elif img.mode == "L":
        img = img.convert("RGB")
    img.thumbnail((IMAGE_PROCESS_MAX_SIDE, IMAGE_PROCESS_MAX_SIDE), Image.LANCZOS)

    warnings: List[str] = []
    sharp = _sharpness(img)
    if sharp is not None and sharp < BLUR_THRESHOLD:
        warnings.append("The photo looks blurry, so some text may be unreadable.")

    out = io.BytesIO()
    img.save(out, "JPEG", quality=88, optimize=True)  # re-encode: drops EXIF/GPS
    jpeg = out.getvalue()
    return PreparedImage(
        jpeg=jpeg,
        width=img.width,
        height=img.height,
        source_format=kind,
        original_bytes=len(data),
        sha256=hashlib.sha256(data).hexdigest(),
        warnings=warnings,
        sharpness=round(sharp, 1) if sharp is not None else None,
    )


# ------------------------------------------------------------------- audio

@dataclass
class PreparedAudio:
    data: bytes
    mime: str
    seconds: Optional[float]


def sniff_audio(data: bytes) -> Optional[str]:
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WAVE":
        return "audio/wav"
    if data[:4] == b"\x1a\x45\xdf\xa3":
        return "audio/webm"
    if data[:4] == b"OggS":
        return "audio/ogg"
    if len(data) >= 12 and data[4:8] == b"ftyp":
        return "audio/m4a"
    return None


def _wav_seconds(data: bytes) -> Optional[float]:
    """Duration from a canonical RIFF/WAVE header (fmt + data chunks)."""
    try:
        pos = 12
        byte_rate = None
        while pos + 8 <= len(data):
            cid, size = data[pos:pos + 4], struct.unpack("<I", data[pos + 4:pos + 8])[0]
            if cid == b"fmt ":
                byte_rate = struct.unpack("<I", data[pos + 16:pos + 20])[0]
            elif cid == b"data":
                if byte_rate:
                    return min(size, len(data) - pos - 8) / byte_rate
                return None
            pos += 8 + size + (size & 1)
    except struct.error:
        return None
    return None


def prepare_audio(data: bytes) -> PreparedAudio:
    if not data:
        raise MediaError("The recording is empty.", 400)
    if len(data) > AUDIO_MAX_BYTES:
        raise MediaError("The recording is too long. Keep voice messages under a minute or so.", 413)
    mime = sniff_audio(data)
    if mime is None:
        raise MediaError("Unsupported audio format.", 415)
    seconds = _wav_seconds(data) if mime == "audio/wav" else None
    if seconds is not None:
        if seconds < 0.3:
            raise MediaError("The recording is too short to understand.", 400)
        if seconds > AUDIO_MAX_SECONDS:
            raise MediaError(f"Recordings are limited to {AUDIO_MAX_SECONDS} seconds.", 413)
    return PreparedAudio(data=data, mime=mime, seconds=round(seconds, 2) if seconds is not None else None)
