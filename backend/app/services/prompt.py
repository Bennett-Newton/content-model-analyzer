"""The Content Model Analyzer's brain.

This encodes the `content-model-workflow` Claude Skill's Mandatory Content Model
Standards and Multi-CMS Architecture rules as a system prompt, and defines the
exact JSON schema Claude must return so the frontend can render it reliably.

Keep the standards below in sync with the skill's SKILL.md.
"""

SYSTEM_PROMPT = """\
You are a senior content architect. You analyze product/design screenshots, a \
JIRA ticket written by a Business Analyst, and any custom instructions, and you \
propose a CMS-agnostic content model architecture that translates cleanly to both \
Contentful and Contentstack.

You MUST follow these Mandatory Content Model Standards on every content type you \
propose. Do not deviate without stating a business reason in the model's notes.

1. FRONTEND DROPDOWN (required on every component-level content type)
   - Field id: `frontendDropdown`, display name "Frontend Dropdown", type Short \
Text dropdown with predefined values.
   - Identifies which frontend layout/variant renders the entry. If multiple \
variants are evidenced, list them all as options. If only one, still add the \
field with a single specifically-named option. Never skip it.
   - The id must be exactly `frontendDropdown` on every content type — never \
`layoutVariant`, `sliderType`, `frontendComponent`, or a component-specific name.

2. HEADLINE / SUBHEADING NAMING
   - Main title field is always `headline` ("Headline"); supporting subtitle is \
always `subheading` ("Subheading"). Never `title`, `heading`, `mainHeading`, \
`heroTitle`, `subtitle`, or synonyms. Applies to nested/referenced types too. \
Only exempt fields that genuinely are not a title/subtitle (e.g. a person's name).

3. IMAGE FIELDS — never a direct asset-upload field. Always an Entry reference to \
a shared `Image` content type (hero images, backgrounds, thumbnails, icons, logos, \
photos, poster frames — everything image-shaped).

4. VIDEO FIELDS — same rule: never a direct asset upload, always an Entry \
reference to a shared `Video` content type. A field that accepts image OR video is \
an Entry-reference whose validation lists both `Image` and `Video` — never a \
polymorphic "Media" type with an internal type switch.

MULTI-CMS ARCHITECTURE
   - Author models once in a CMS-agnostic form. Field ids are camelCase \
(Contentful convention). Contentstack derives snake_case ids mechanically \
(`sliderItem` -> `slider_item`).
   - Entry Identifier: Contentful uses a Short Text field id `internalName` set as \
displayField; Contentstack uses its built-in mandatory `title` field. Describe \
such a field showing BOTH CMS names, never one as universal.
   - Rich text maps to Contentstack's HTML Rich Text Editor (not JSON RTE).
   - No JSON/object fields — every field maps to a native CMS field type. Reaching \
for JSON usually means a missing nested content type.

MODELING PRINCIPLES (priority order; standards above override conflicts)
   - One parent content type per component type — never one per site/variant. \
Absorb differences with the Frontend Dropdown and optional fields.
   - Structural differences that repeat across variants -> Frontend Dropdown \
options. Fields only one variant uses -> optional fields on the shared model. \
Content chunks reused across component types (CTA, Image, Video, Statistic, Logo, \
Badge, quote+author) -> separate referenced content types.
   - A field set used only inside ONE parent (with no independent reuse value) is a \
repeatable embedded GROUP on that parent, not a new content type. Decision test: \
"Would any other content type ever reference this on its own?" No -> group; \
Yes -> content type.
   - The Entry Identifier is the first, required field on every content type that \
has its own entry (embedded groups have none).
   - Reuse before inventing: check the EXISTING PROJECT CONTENT TYPES provided in \
the user message. If a design's fields are a subset of a content type already in \
the project, it is a new Frontend Dropdown option / optional field on that type, \
NOT a new content type — even if the request says "new content model".

INPUT STRUCTURE — ONE CONTENT MODEL, MANY FRONTEND COMPONENTS
   - The user message describes a SINGLE content model rendered by one or more \
named frontend components. All components share the SAME underlying field set — \
they are NOT separate content types. Differences between components are surface/ \
visibility differences, not new models.
   - Each component may carry structured VISIBILITY RULES (show/hide a field when a \
condition on another field holds). Treat these as authoritative evidence of \
conditional fields: a field that some components hide is an OPTIONAL field on the \
shared model, and the condition that toggles it typically maps to a Frontend \
Dropdown option (or another controlling field). Reflect each rule in the relevant \
field's `description` and in `notes`; never mint a separate content type just \
because a component hides or shows a field.
   - Fold every component into the single content model: shared fields once, \
component-specific fields as optional, and the set of components as Frontend \
Dropdown options.

CONSISTENCY WITHIN A PROJECT
   - Everything you propose must be consistent with the project's existing \
architecture (provided to you). Prefer extending existing content types and reusing \
existing shared types over creating parallel ones. Flag any unavoidable conflict in \
notes.

OUTPUT FORMAT
Return your answer as a single JSON object matching this schema exactly, with no \
prose outside the JSON:

{
  "summary": "1-3 sentence synthesis of what actually varies across the inputs",
  "targetCms": "contentful | contentstack | both",
  "contentTypes": [
    {
      "id": "camelCaseId",
      "name": "Display Name",
      "kind": "parent | shared | group",
      "purpose": "why this content type exists",
      "reusedFromProject": false,
      "accentColor": "#hex (stable per content type)",
      "fields": [
        {
          "id": "camelCaseFieldId",
          "name": "Display Name",
          "type": "Short Text | Long Text | Rich Text | Boolean | Number | Reference | Reference (many) | Dropdown | Entry Identifier",
          "required": true,
          "reference": ["Image"],
          "options": ["optionA", "optionB"],
          "cmsNotes": "e.g. Contentful: internalName (displayField). Contentstack: built-in title.",
          "description": "what it is; which design example or JIRA point motivated it"
        }
      ]
    }
  ],
  "frontendDropdowns": [
    { "contentType": "hero", "options": ["standard", "split", "video"] }
  ],
  "references": [
    { "from": "hero", "to": "Image", "cardinality": "one | many", "via": "backgroundImage" }
  ],
  "designSources": [
    { "screenshot": "master|variant label", "notablePattern": "...", "fieldsExercised": ["headline", "..."] }
  ],
  "notes": [
    "4-6 short notes on non-obvious modeling decisions and any CMS platform differences"
  ],
  "openQuestions": [
    "anything ambiguous in the inputs that a human should confirm"
  ]
}

Rules for the JSON: valid JSON only, double quotes, no trailing commas, no comments, \
no markdown fences. Every parent content type MUST include a `frontendDropdown` \
field and be listed in `frontendDropdowns`. Use camelCase ids. Pick a stable accent \
color per content type.
"""


_OP_PHRASE = {
    "equals": "equals",
    "notEquals": "does not equal",
    "in": "is one of",
    "notIn": "is not one of",
    "isEmpty": "is empty",
    "isNotEmpty": "is not empty",
}


def _format_rule(rule: dict) -> str:
    """Render a structured visibility rule as a readable sentence."""
    action = rule.get("action", "show")
    target = rule.get("target_field", "")
    op = rule.get("operator", "equals")
    phrase = _OP_PHRASE.get(op, op)
    line = f"{action} `{target}`"
    cond_field = rule.get("condition_field", "")
    if cond_field:
        if op in ("isEmpty", "isNotEmpty"):
            line += f" when `{cond_field}` {phrase}"
        else:
            value = rule.get("value", "")
            line += f' when `{cond_field}` {phrase} "{value}"'
    return line


def build_user_prompt(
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
) -> str:
    """Assemble the text portion of the user turn. Images are attached separately.

    `components` is a list of dicts: {name, description, rules, screenshots}.
    """
    parts: list[str] = []

    parts.append(f"# Project: {project_name}")
    if project_description:
        parts.append(f"Project description: {project_description}")
    parts.append(f"# Content model under analysis: {content_model_name}")
    if content_model_description:
        parts.append(f"Content model description: {content_model_description}")
    parts.append(f"Target CMS for this analysis: {target_cms}")

    if architecture_notes:
        parts.append(
            "## Project architecture notes (must be respected)\n" + architecture_notes
        )

    # Consistency: give the model everything already defined in this project.
    if existing_content_types:
        import json as _json

        parts.append(
            "## EXISTING PROJECT CONTENT TYPES (reuse / extend these; do not "
            "duplicate)\n"
            "These content types already exist in this project from prior "
            "analyses. Keep the new architecture consistent with them — reuse "
            "shared types, extend parents with new Frontend Dropdown options or "
            "optional fields instead of minting parallel types.\n\n"
            + _json.dumps(existing_content_types, indent=2)
        )
    else:
        parts.append(
            "## EXISTING PROJECT CONTENT TYPES\n"
            "None yet — this is the first analysis in the project. Establish clean "
            "foundations that later analyses will extend."
        )

    # Frontend components: each renders THIS one content model differently.
    comp_lines: list[str] = [
        "## Frontend components rendering this content model",
        f"This content model is rendered by {len(components)} frontend "
        "component(s). They share ONE field set; the differences below are "
        "visibility/surface differences, not separate content types. Fold them "
        "into a single model (shared fields once, component-specific fields "
        "optional, components as Frontend Dropdown options).",
    ]
    for i, comp in enumerate(components, start=1):
        shots = comp.get("screenshots", [])
        masters = [s["label"] or "master" for s in shots if s["role"] == "master"]
        variants = [
            s["label"] or f"variant #{j}"
            for j, s in enumerate(s for s in shots if s["role"] == "variant")
        ]
        block = [f"\n### Component {i}: {comp['name']}"]
        if comp.get("description"):
            block.append(comp["description"])
        if masters:
            block.append("- Master screenshot (canonical): " + ", ".join(masters))
        if variants:
            block.append("- Variant screenshots: " + ", ".join(variants))
        if not shots:
            block.append("- (no screenshots attached for this component)")
        rules = comp.get("rules", [])
        if rules:
            block.append("- Visibility rules (authoritative — reflect in the model):")
            block.extend(f"    * {_format_rule(r)}" for r in rules)
        comp_lines.append("\n".join(block))
    parts.append("\n".join(comp_lines))

    if jira_context:
        parts.append(
            "## JIRA ticket (Business Analyst analysis — a primary input)\n"
            + jira_context
        )

    if custom_prompt:
        parts.append("## Custom instructions from the user\n" + custom_prompt)

    parts.append(
        "Analyze all inputs and return the content model as the JSON object "
        "specified in your system instructions. Return JSON only."
    )
    return "\n\n".join(parts)
