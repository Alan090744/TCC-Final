"""Automatic caption generation for lesson videos."""

from __future__ import annotations

import json
import mimetypes
import re
import uuid
from pathlib import Path
from urllib import error, request

from django.conf import settings

from .models import Lesson


CAPTION_FIELDS = {
    "pt": "caption_pt_text",
    "en": "caption_en_text",
    "es": "caption_es_text",
}
LANGUAGE_NAMES = {
    "pt": "Brazilian Portuguese",
    "en": "English",
    "es": "Spanish",
}


class AutoCaptionError(Exception):
    """Base error for automatic caption generation."""

    status_code = 400


class AutoCaptionNotConfigured(AutoCaptionError):
    status_code = 503


class AutoCaptionUnsupported(AutoCaptionError):
    status_code = 400


def caption_field(language: str) -> str:
    try:
        return CAPTION_FIELDS[language]
    except KeyError as error:
        raise AutoCaptionUnsupported("Idioma de legenda nao suportado.") from error


def existing_caption(lesson: Lesson, language: str) -> str:
    return getattr(lesson, caption_field(language), "") or ""


def generate_lesson_caption(lesson: Lesson, language: str) -> str:
    """Generate, persist and return a WebVTT caption track for a lesson."""

    language = language.lower().strip()
    field = caption_field(language)
    current = getattr(lesson, field, "") or ""

    if current.strip():
        return current

    _ensure_caption_configured()
    _ensure_video_file_supported(lesson)

    source_language = getattr(settings, "AUTO_CAPTION_SOURCE_LANGUAGE", "pt").lower().strip()

    if language == source_language:
        caption_text = _transcribe_video_to_vtt(lesson, source_language)
    elif language == "en":
        caption_text = _translate_audio_to_english_vtt(lesson)
    else:
        source_caption = _ensure_source_caption(lesson, source_language)
        caption_text = _translate_vtt(source_caption, language)

    caption_text = _clean_vtt(caption_text)
    setattr(lesson, field, caption_text)
    lesson.save(update_fields=(field, "updated_at"))
    return caption_text


def _ensure_source_caption(lesson: Lesson, source_language: str) -> str:
    field = caption_field(source_language)
    caption_text = getattr(lesson, field, "") or ""

    if caption_text.strip():
        return caption_text

    caption_text = _transcribe_video_to_vtt(lesson, source_language)
    setattr(lesson, field, caption_text)
    lesson.save(update_fields=(field, "updated_at"))
    return caption_text


def _ensure_caption_configured() -> None:
    if not getattr(settings, "OPENAI_API_KEY", ""):
        raise AutoCaptionNotConfigured(
            "Geracao automatica de legendas ainda nao configurada. Defina OPENAI_API_KEY no backend.",
        )


def _ensure_video_file_supported(lesson: Lesson) -> None:
    if not lesson.video_file:
        raise AutoCaptionUnsupported(
            "Legenda automatica so esta disponivel para video enviado pelo professor.",
        )

    path = Path(lesson.video_file.path)

    if not path.exists():
        raise AutoCaptionUnsupported("Arquivo de video da aula nao foi encontrado.")

    max_bytes = getattr(settings, "AUTO_CAPTION_MAX_VIDEO_BYTES", 25 * 1024 * 1024)

    if path.stat().st_size > max_bytes:
        max_mb = round(max_bytes / (1024 * 1024))
        raise AutoCaptionUnsupported(
            f"Video acima de {max_mb} MB. Envie um arquivo menor para gerar legenda automatica.",
        )


def _transcribe_video_to_vtt(lesson: Lesson, source_language: str) -> str:
    return _post_audio(
        "/audio/transcriptions",
        lesson,
        {
            "model": getattr(settings, "OPENAI_TRANSCRIPTION_MODEL", "whisper-1"),
            "response_format": "vtt",
            "language": source_language,
        },
    )


def _translate_audio_to_english_vtt(lesson: Lesson) -> str:
    return _post_audio(
        "/audio/translations",
        lesson,
        {
            "model": "whisper-1",
            "response_format": "vtt",
        },
    )


def _translate_vtt(source_vtt: str, language: str) -> str:
    target = LANGUAGE_NAMES[language]
    prompt = (
        f"Translate this WebVTT caption file to {target}. "
        "Return only valid WebVTT. Preserve cue timestamps, cue order and blank lines. "
        "Translate only spoken caption text.\n\n"
        f"{source_vtt}"
    )
    payload = {
        "model": getattr(settings, "OPENAI_TEXT_MODEL", "gpt-5"),
        "input": prompt,
    }
    response_json = _post_json("/responses", payload)
    text = response_json.get("output_text") or _extract_response_text(response_json)

    if not text:
        raise AutoCaptionError("Nao foi possivel traduzir a legenda automaticamente.")

    return text


def _post_audio(endpoint: str, lesson: Lesson, fields: dict[str, str]) -> str:
    path = Path(lesson.video_file.path)
    content_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    body, boundary = _multipart_body(
        fields,
        {
            "file": {
                "filename": path.name,
                "content_type": content_type,
                "content": path.read_bytes(),
            },
        },
    )
    response_body = _openai_request(
        endpoint,
        body,
        {
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
    )
    return response_body.decode("utf-8", errors="replace")


def _post_json(endpoint: str, payload: dict) -> dict:
    response_body = _openai_request(
        endpoint,
        json.dumps(payload).encode("utf-8"),
        {
            "Content-Type": "application/json",
        },
    )
    return json.loads(response_body.decode("utf-8"))


def _openai_request(endpoint: str, body: bytes, headers: dict[str, str]) -> bytes:
    base_url = getattr(settings, "OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    api_key = getattr(settings, "OPENAI_API_KEY", "")
    api_request = request.Request(
        f"{base_url}{endpoint}",
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            **headers,
        },
        method="POST",
    )

    try:
        with request.urlopen(api_request, timeout=getattr(settings, "AUTO_CAPTION_TIMEOUT", 120)) as response:
            return response.read()
    except error.HTTPError as http_error:
        detail = http_error.read().decode("utf-8", errors="replace")
        raise AutoCaptionError(_openai_error_message(detail)) from http_error
    except error.URLError as url_error:
        raise AutoCaptionError("Nao foi possivel conectar ao servico de legenda automatica.") from url_error


def _multipart_body(fields: dict[str, str], files: dict[str, dict[str, bytes | str]]) -> tuple[bytes, str]:
    boundary = f"----CPSAcademy{uuid.uuid4().hex}"
    chunks: list[bytes] = []

    for name, value in fields.items():
        chunks.extend(
            [
                f"--{boundary}\r\n".encode("utf-8"),
                f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode("utf-8"),
                str(value).encode("utf-8"),
                b"\r\n",
            ],
        )

    for name, file_info in files.items():
        chunks.extend(
            [
                f"--{boundary}\r\n".encode("utf-8"),
                (
                    f'Content-Disposition: form-data; name="{name}"; '
                    f'filename="{file_info["filename"]}"\r\n'
                ).encode("utf-8"),
                f'Content-Type: {file_info["content_type"]}\r\n\r\n'.encode("utf-8"),
                file_info["content"],
                b"\r\n",
            ],
        )

    chunks.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(chunks), boundary


def _extract_response_text(response_json: dict) -> str:
    parts: list[str] = []

    for item in response_json.get("output", []):
        for content in item.get("content", []):
            text = content.get("text")

            if text:
                parts.append(text)

    return "\n".join(parts).strip()


def _openai_error_message(raw_detail: str) -> str:
    try:
        payload = json.loads(raw_detail)
        message = payload.get("error", {}).get("message")

        if message:
            return f"Servico de legenda automatica recusou a geracao: {message}"
    except json.JSONDecodeError:
        pass

    return "Servico de legenda automatica recusou a geracao."


def _clean_vtt(value: str) -> str:
    text = value.strip()
    text = re.sub(r"^```(?:vtt|webvtt)?\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*```$", "", text)

    if not text.upper().startswith("WEBVTT"):
        text = f"WEBVTT\n\n{text}"

    return text.strip() + "\n"
