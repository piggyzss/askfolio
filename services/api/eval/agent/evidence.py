"""Deterministic evidence coverage against human-annotated supporting documents.

This is a document-level proxy: it checks whether at least one annotated
supporting document for each required fact entered the Agent evidence pool.
It does not prove that the retrieved passage semantically entails the fact.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class EvidenceScore:
    """Per-sample coverage of required facts' annotated supporting documents."""

    required_facts: int
    supported_facts: int
    unsupported_facts: int
    coverage_rate: float | None
    fact_details: tuple[dict[str, Any], ...]


def score_evidence(
    evidence_docs: Sequence[str], sample: dict[str, Any]
) -> EvidenceScore | None:
    """Score facts whose at-least-one acceptable supporting document was retrieved.

    Each required_facts item must contain a non-empty id and supporting_docs
    list. A fact is covered when any of its supporting documents is present
    in the final evidence pool. Unannotated samples return None.
    """
    raw_facts = sample.get("required_facts")
    if raw_facts is None:
        return None
    if not isinstance(raw_facts, list):
        raise ValueError("required_facts must be a list")

    available_docs = set(evidence_docs)
    fact_ids: set[str] = set()
    details: list[dict[str, Any]] = []
    for fact in raw_facts:
        if not isinstance(fact, dict):
            raise ValueError("each required fact must be an object")
        fact_id = fact.get("id")
        supporting_docs = fact.get("supporting_docs")
        if not isinstance(fact_id, str) or not fact_id:
            raise ValueError("each required fact must have a non-empty id")
        if fact_id in fact_ids:
            raise ValueError(f"duplicate required fact id: {fact_id}")
        fact_ids.add(fact_id)
        if (
            not isinstance(supporting_docs, list)
            or not supporting_docs
            or not all(isinstance(doc, str) and doc for doc in supporting_docs)
        ):
            raise ValueError(f"fact {fact_id} must have non-empty supporting_docs")

        matched_docs = sorted(available_docs.intersection(supporting_docs))
        details.append(
            {
                "fact_id": fact_id,
                "covered": bool(matched_docs),
                "supporting_docs": supporting_docs,
                "matched_docs": matched_docs,
            }
        )

    total = len(details)
    covered = sum(item["covered"] for item in details)
    return EvidenceScore(
        required_facts=total,
        supported_facts=covered,
        unsupported_facts=total - covered,
        coverage_rate=round(covered / total, 3) if total else None,
        fact_details=tuple(details),
    )


def summarize_evidence(scores: Sequence[EvidenceScore]) -> dict[str, int | float | None]:
    """Aggregate fact counts, not per-question percentages."""
    total = sum(item.required_facts for item in scores)
    covered = sum(item.supported_facts for item in scores)
    return {
        "samples_evaluated": len(scores),
        "required_facts": total,
        "supported_facts": covered,
        "unsupported_facts": total - covered,
        "supporting_doc_coverage_rate": round(covered / total, 3) if total else None,
    }
