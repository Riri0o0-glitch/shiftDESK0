import json
import logging
import os
import uuid
from datetime import date
from typing import Annotated, Literal, Union

import httpx
from pydantic import AnyHttpUrl, BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator

logger = logging.getLogger(__name__)


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True, str_strip_whitespace=True)


class WorkspaceGenerationRequest(StrictModel):
    goal: str = Field(min_length=3, max_length=2000)
    description: str = Field(default="", max_length=2000)
    workspace_type: Literal["study", "project"] = Field(alias="type")

    @field_validator("workspace_type", mode="before")
    @classmethod
    def normalize_workspace_type(cls, value):
        return value.strip().lower() if isinstance(value, str) else value


class ChecklistItem(StrictModel):
    title: str = Field(min_length=1, max_length=200)
    detail: str | None = Field(default=None, max_length=500)


class SuggestionItem(StrictModel):
    title: str = Field(min_length=1, max_length=200)
    detail: str | None = Field(default=None, max_length=500)


class ResourceItem(StrictModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=500)
    url: AnyHttpUrl | None = None


class TopicItem(StrictModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=500)


class ScheduleItem(StrictModel):
    title: str = Field(min_length=1, max_length=200)
    duration_minutes: int | None = Field(default=None, alias="durationMinutes", strict=True, gt=0, le=1440)


class SuggestedTask(StrictModel):
    title: str = Field(min_length=1, max_length=200)
    priority: Literal["high", "medium", "low"] | None = None


class SuggestedMilestone(StrictModel):
    title: str = Field(min_length=1, max_length=200)
    target_date: str | None = Field(default=None, alias="targetDate")

    @field_validator("target_date")
    @classmethod
    def validate_target_date(cls, value):
        if value is None:
            return value
        try:
            parsed = date.fromisoformat(value)
        except ValueError as exc:
            raise ValueError("targetDate must be a valid YYYY-MM-DD date.") from exc
        if parsed.isoformat() != value:
            raise ValueError("targetDate must use YYYY-MM-DD format.")
        return value


HelpfulSuggestion = Annotated[str, Field(min_length=1, max_length=500)]


class SectionFields(StrictModel):
    title: str = Field(min_length=1, max_length=100)
    order: int = Field(ge=0, strict=True)


class GeneratedChecklistSection(SectionFields):
    type: Literal["checklist"]
    items: list[ChecklistItem] = Field(min_length=1, max_length=20)


class GeneratedSuggestionsSection(SectionFields):
    type: Literal["suggestions"]
    items: list[SuggestionItem] = Field(min_length=1, max_length=20)


class GeneratedResourcesSection(SectionFields):
    type: Literal["resources"]
    items: list[ResourceItem] = Field(min_length=1, max_length=20)


class GeneratedTopicsSection(SectionFields):
    type: Literal["topics"]
    items: list[TopicItem] = Field(min_length=1, max_length=20)


class GeneratedScheduleSection(SectionFields):
    type: Literal["schedule"]
    items: list[ScheduleItem] = Field(min_length=1, max_length=20)


GeneratedSection = Annotated[
    Union[
        GeneratedChecklistSection,
        GeneratedSuggestionsSection,
        GeneratedResourcesSection,
        GeneratedTopicsSection,
        GeneratedScheduleSection,
    ],
    Field(discriminator="type"),
]


class ChecklistSection(GeneratedChecklistSection):
    id: str = Field(min_length=1)


class SuggestionsSection(GeneratedSuggestionsSection):
    id: str = Field(min_length=1)


class ResourcesSection(GeneratedResourcesSection):
    id: str = Field(min_length=1)


class TopicsSection(GeneratedTopicsSection):
    id: str = Field(min_length=1)


class ScheduleSection(GeneratedScheduleSection):
    id: str = Field(min_length=1)


WorkspaceSection = Annotated[
    Union[
        ChecklistSection,
        SuggestionsSection,
        ResourcesSection,
        TopicsSection,
        ScheduleSection,
    ],
    Field(discriminator="type"),
]


class GeneratedWorkspaceContent(StrictModel):
    name: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1, max_length=2000)
    sections: list[GeneratedSection] = Field(min_length=1, max_length=10)
    suggested_tasks: list[SuggestedTask] = Field(alias="suggestedTasks", min_length=1, max_length=20)
    suggested_milestones: list[SuggestedMilestone] = Field(
        default_factory=list,
        alias="suggestedMilestones",
        max_length=12,
    )
    helpful_suggestions: list[HelpfulSuggestion] = Field(alias="helpfulSuggestions", min_length=1, max_length=8)

    @model_validator(mode="after")
    def validate_section_order(self):
        orders = [section.order for section in self.sections]
        if len(orders) != len(set(orders)):
            raise ValueError("Section order values must be unique.")
        return self


class AIWorkspaceDraft(StrictModel):
    schema_version: Literal[1] = Field(alias="schemaVersion")
    name: str = Field(min_length=1, max_length=100)
    goal: str = Field(min_length=3, max_length=2000)
    description: str = Field(min_length=1, max_length=2000)
    workspace_type: Literal["study", "project"] = Field(alias="type")
    sections: list[WorkspaceSection] = Field(min_length=1, max_length=10)
    suggested_tasks: list[SuggestedTask] = Field(alias="suggestedTasks", min_length=1, max_length=20)
    suggested_milestones: list[SuggestedMilestone] = Field(
        default_factory=list,
        alias="suggestedMilestones",
        max_length=12,
    )
    helpful_suggestions: list[HelpfulSuggestion] = Field(alias="helpfulSuggestions", min_length=1, max_length=8)


class WorkspaceAIConfigurationError(Exception):
    pass


class WorkspaceAIProviderError(Exception):
    pass


class WorkspaceAIUnavailableError(Exception):
    pass


class WorkspaceAITimeoutError(Exception):
    pass


def _request_gemini(prompt):
    from google import genai
    from google.genai import types
    from google.genai.errors import APIError

    api_key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_MODEL") or "gemini-3.6-flash"
    if not api_key:
        raise WorkspaceAIConfigurationError("Gemini API configuration is missing.")

    logger.info("Creating Gemini client for model %s.", model)
    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=30000,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )
    logger.info("Gemini client created.")
    try:
        logger.info("Starting Gemini generation request.")
        try:
            response = client.models.generate_content(
                model=model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_json_schema=GeneratedWorkspaceContent.model_json_schema(by_alias=True),
                    automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
                ),
            )
        except httpx.TimeoutException as exc:
            raise WorkspaceAITimeoutError("Gemini workspace generation timed out.") from exc
        except APIError as exc:
            logger.warning("Gemini API returned HTTP %s (%s).", exc.code, exc.status)
            if exc.code == 504 or exc.status == "DEADLINE_EXCEEDED":
                raise WorkspaceAITimeoutError("Gemini workspace generation timed out.") from exc
            if exc.code == 503 or exc.status == "UNAVAILABLE":
                raise WorkspaceAIUnavailableError("Gemini is temporarily unavailable.") from exc
            raise WorkspaceAIProviderError("Gemini could not generate a workspace draft.") from exc
        logger.info("Gemini generation request completed.")

        logger.info("Extracting Gemini response text.")
        response_text = response.text
        if not response_text:
            finish_reasons = [
                str(candidate.finish_reason)
                for candidate in (response.candidates or [])
                if candidate.finish_reason is not None
            ]
            logger.warning("Gemini returned no text; finish reasons: %s", finish_reasons or ["unknown"])
            raise WorkspaceAIProviderError("Gemini returned no workspace draft text.")
        logger.info("Gemini response text extracted.")

        logger.info("Validating Gemini workspace JSON.")
        try:
            generated = GeneratedWorkspaceContent.model_validate_json(response_text)
        except ValidationError as exc:
            logger.warning("Gemini workspace response failed schema validation.")
            raise WorkspaceAIProviderError("Gemini returned an invalid workspace draft.") from exc
        logger.info("Gemini workspace response validated.")
        return generated
    finally:
        client.close()


def generate_workspace_draft(generation_request):
    prompt = (
        "Create a practical ShiftDesk workspace configuration from the user's goal and context. "
        "Return only the requested structured JSON. Use the requested workspace type exactly. "
        "Do not include section IDs. Section orders must be unique non-negative integers. "
        "Use an empty suggestedMilestones array if milestones are not appropriate. "
        "Only include ISO YYYY-MM-DD targetDate values when a date is supported by the input. "
        "Schedule durationMinutes values must be positive and no more than 1440. "
        "Use only checklist, suggestions, resources, topics, and schedule section types.\n"
        f"User input: {json.dumps({'goal': generation_request.goal, 'description': generation_request.description, 'type': generation_request.workspace_type})}"
    )
    generated = _request_gemini(prompt)
    try:
        payload = generated.model_dump(mode="json", by_alias=True, exclude_none=True)
        payload.update({
            "schemaVersion": 1,
            "goal": generation_request.goal,
            "type": generation_request.workspace_type,
            "sections": [
                {"id": str(uuid.uuid4()), **section.model_dump(mode="json", by_alias=True)}
                for section in generated.sections
            ],
        })
        return AIWorkspaceDraft.model_validate(payload)
    except ValidationError as exc:
        logger.warning("Generated workspace draft failed final schema validation.")
        raise WorkspaceAIProviderError("Gemini returned an invalid workspace draft.") from exc
