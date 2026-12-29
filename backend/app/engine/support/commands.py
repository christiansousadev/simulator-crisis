"""Closed, typed payloads of every support command (extra fields forbidden, bounded strings)."""

from typing import Annotated, Any, Dict, List, Literal, Type

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.engine.support.cases import CATEGORIES, ESCALATION_REASONS, QUESTIONS, SOLUTIONS, UPDATE_TEMPLATES

# M10 may generate 30 tickets and two investigations per shift, up to 100,000 shifts.
TicketId = Annotated[str, StringConstraints(pattern=r"^T-\d{3,7}$", max_length=9)]
InvestigationId = Annotated[str, StringConstraints(pattern=r"^INV-\d{2,6}$", max_length=10)]
AgentId = Annotated[str, StringConstraints(pattern=r"^A-\d{2}$", max_length=4)]
Ident = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,40}$")]


class _Payload(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class TriagePayload(_Payload):
    ticket_id: TicketId
    category_id: Literal[CATEGORIES]  # type: ignore[valid-type]
    priority: Literal["P1", "P2", "P3", "P4"]


class PublishUpdatePayload(_Payload):
    ticket_id: TicketId
    template_id: Literal[UPDATE_TEMPLATES]  # type: ignore[valid-type]


class AskUserPayload(_Payload):
    ticket_id: TicketId
    question_id: Literal[QUESTIONS]  # type: ignore[valid-type]


class AssignPayload(_Payload):
    ticket_id: TicketId
    agent_id: AgentId


class TicketPayload(_Payload):
    ticket_id: TicketId


class EscalatePayload(_Payload):
    ticket_id: TicketId
    target_tier: Literal["N2", "N3"]
    reason_id: Literal[ESCALATION_REASONS]  # type: ignore[valid-type]


class ApplySolutionPayload(_Payload):
    ticket_id: TicketId
    solution_id: Literal[tuple(SOLUTIONS)]  # type: ignore[valid-type]


class AgentPayload(_Payload):
    agent_id: AgentId


class AbandonPayload(_Payload):
    confirm: bool


COMMON_PAYLOADS: Dict[str, Type[BaseModel]] = {
    "triage_ticket": TriagePayload,
    "publish_update": PublishUpdatePayload,
    "ask_user": AskUserPayload,
    "assign_ticket": AssignPayload,
    "start_work": TicketPayload,
    "escalate_ticket": EscalatePayload,
    "apply_solution": ApplySolutionPayload,
    "schedule_break": AgentPayload,
    "abandon_run": AbandonPayload,
}


def validate_payload(mode, action: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Return the normalized payload or raise pydantic.ValidationError / KeyError."""
    models = {**COMMON_PAYLOADS, **mode.payload_models()}
    model = models[action]
    return model.model_validate(payload).model_dump(mode="json")


__all__: List[str] = ["validate_payload", "COMMON_PAYLOADS", "Field"]
