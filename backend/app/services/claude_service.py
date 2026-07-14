"""Anthropic Claude multimodal analysis: screenshots + JIRA + prompt -> content model."""

import base64
import json
import os

from anthropic import Anthropic

from ..config import get_settings
from .prompt import SYSTEM_PROMPT, build_user_prompt

# Anthropic image blocks accept these media types.
_SUPPORTED_MEDIA = {"image/png", "image/jpeg", "image/gif", "image/webp"}
_MAX_TOKENS = 8000


class ClaudeError(Exception):
    pass


def _client() -> Anthropic:
    settings = get_settings()
    if not settings.anthropic_configured:
        raise ClaudeError(
            "ANTHROPIC_API_KEY is not set in the backend .env."
        )
    return Anthropic(api_key=settings.anthropic_api_key)


def _image_block(path: str, media_type: str) -> dict:
    with open(path, "rb") as fh:
        data = base64.standard_b64encode(fh.read()).decode()
    mt = media_type if media_type in _SUPPORTED_MEDIA else "image/png"
    return {
        "type": "image",
        "source": {"type": "base64", "media_type": mt, "data": data},
    }


def _extract_json(text: str) -> dict:
    """Pull a JSON object out of the model's response, tolerating stray fences."""
    text = text.strip()
    if text.startswith("```"):
        # strip ```json ... ``` fences if present
        text = text.split("```", 2)[1]
        if text.startswith("json"):
            text = text[4:]
        text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        # Fall back to the outermost { ... } span.
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            return json.loads(text[start : end + 1])
        raise


def analyze(
    *,
    project_name: str,
    project_description: str,
    architecture_notes: str,
    content_model_name: str,
    content_model_description: str,
    target_cms: str,
    existing_content_types: list[dict] | None,
    jira_context: str,
    custom_prompt: str,
    components: list[dict],
) -> tuple[dict, str]:
    """Run the analysis.

    `components` is a list of dicts:
        {name, description, rules, screenshots: [{path, media_type, role, label}]}.
    Returns (structured_model_dict, raw_text).
    """
    settings = get_settings()
    client = _client()

    user_text = build_user_prompt(
        project_name=project_name,
        project_description=project_description,
        architecture_notes=architecture_notes,
        content_model_name=content_model_name,
        content_model_description=content_model_description,
        target_cms=target_cms,
        existing_content_types=existing_content_types,
        jira_context=jira_context,
        custom_prompt=custom_prompt,
        components=components,
    )

    content: list[dict] = []
    # Group images by component so the model sees which screens belong together;
    # within a component, order master-first to anchor on the canonical instance.
    for comp in components:
        shots = sorted(
            comp.get("screenshots", []),
            key=lambda s: 0 if s["role"] == "master" else 1,
        )
        for shot in shots:
            if not os.path.exists(shot["path"]):
                continue
            role = "MASTER" if shot["role"] == "master" else "VARIANT"
            label = shot["label"] or role
            content.append(
                {"type": "text", "text": f"[COMPONENT: {comp['name']}] [{role}] {label}"}
            )
            content.append(_image_block(shot["path"], shot["media_type"]))
    content.append({"type": "text", "text": user_text})

    try:
        message = client.messages.create(
            model=settings.anthropic_model,
            max_tokens=_MAX_TOKENS,
            system=SYSTEM_PROMPT,
            messages=[{"role": "user", "content": content}],
        )
    except Exception as exc:  # anthropic raises its own error hierarchy
        raise ClaudeError(f"Anthropic API call failed: {exc}") from exc

    raw = "".join(
        block.text for block in message.content if getattr(block, "type", "") == "text"
    )

    try:
        model = _extract_json(raw)
    except json.JSONDecodeError as exc:
        raise ClaudeError(
            f"Claude did not return valid JSON. First 500 chars: {raw[:500]}"
        ) from exc

    return model, raw
