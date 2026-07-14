"""Live JIRA ticket fetch via the Atlassian Cloud REST API v3."""

import base64

import httpx

from ..config import get_settings


class JiraError(Exception):
    pass


def _auth_header(email: str, token: str) -> str:
    raw = f"{email}:{token}".encode()
    return "Basic " + base64.b64encode(raw).decode()


def _adf_to_text(node) -> str:
    """Flatten Atlassian Document Format (rich text) into plain text."""
    if node is None:
        return ""
    if isinstance(node, str):
        return node
    if isinstance(node, list):
        return "".join(_adf_to_text(n) for n in node)
    if not isinstance(node, dict):
        return ""

    node_type = node.get("type")
    if node_type == "text":
        return node.get("text", "")
    if node_type == "hardBreak":
        return "\n"

    inner = _adf_to_text(node.get("content"))
    # Block-level nodes get separating newlines for readability.
    if node_type in {"paragraph", "heading", "listItem", "blockquote", "codeBlock"}:
        return inner + "\n"
    if node_type in {"bulletList", "orderedList"}:
        return inner + "\n"
    return inner


def fetch_ticket(issue_key: str) -> str:
    """Return a plain-text digest of a JIRA ticket: summary, description,
    key fields, and comments. Raises JiraError on failure."""
    settings = get_settings()
    if not settings.jira_configured:
        raise JiraError(
            "JIRA is not configured. Set JIRA_BASE_URL, JIRA_EMAIL and "
            "JIRA_API_TOKEN in the backend .env."
        )

    base = settings.jira_base_url.rstrip("/")
    url = f"{base}/rest/api/3/issue/{issue_key}"
    headers = {
        "Authorization": _auth_header(settings.jira_email, settings.jira_api_token),
        "Accept": "application/json",
    }
    params = {"fields": "summary,description,issuetype,status,labels,comment,priority"}

    try:
        resp = httpx.get(url, headers=headers, params=params, timeout=30.0)
    except httpx.HTTPError as exc:
        raise JiraError(f"Could not reach JIRA: {exc}") from exc

    if resp.status_code == 404:
        raise JiraError(f"JIRA ticket '{issue_key}' not found.")
    if resp.status_code in (401, 403):
        raise JiraError("JIRA authentication failed. Check email / API token.")
    if resp.status_code >= 400:
        raise JiraError(f"JIRA returned {resp.status_code}: {resp.text[:300]}")

    data = resp.json()
    fields = data.get("fields", {})

    lines: list[str] = []
    lines.append(f"Ticket: {issue_key}")
    if fields.get("summary"):
        lines.append(f"Summary: {fields['summary']}")
    if fields.get("issuetype", {}).get("name"):
        lines.append(f"Type: {fields['issuetype']['name']}")
    if fields.get("status", {}).get("name"):
        lines.append(f"Status: {fields['status']['name']}")
    if fields.get("priority", {}).get("name"):
        lines.append(f"Priority: {fields['priority']['name']}")
    if fields.get("labels"):
        lines.append("Labels: " + ", ".join(fields["labels"]))

    description = _adf_to_text(fields.get("description")).strip()
    if description:
        lines.append("\nDescription / BA analysis:\n" + description)

    comments = fields.get("comment", {}).get("comments", [])
    if comments:
        lines.append("\nComments:")
        for c in comments:
            author = c.get("author", {}).get("displayName", "Unknown")
            body = _adf_to_text(c.get("body")).strip()
            if body:
                lines.append(f"- {author}: {body}")

    return "\n".join(lines).strip()
