"""Deterministic evidence coverage against human-annotated evidence.

Document coverage is a coarse proxy: it checks whether an acceptable supporting
document entered the final evidence pool. Span coverage is stricter: it checks
whether a human-annotated source range is fully contained in a retrieved
Evidence range. Neither metric proves semantic entailment.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class EvidenceScore:
    """Per-sample coverage of annotated supporting documents and source spans."""

    required_facts: int
    supported_facts: int
    unsupported_facts: int
    coverage_rate: float | None
    span_annotated_facts: int
    span_supported_facts: int
    span_coverage_rate: float | None
    fact_details: tuple[dict[str, Any], ...]


def score_evidence(
    evidence_docs: Sequence[str],
    sample: dict[str, Any],
    *,
    evidence_spans: Sequence[dict[str, Any]] = (),
) -> EvidenceScore | None:
    """Score document-level and, when annotated, source-span coverage.

    A fact is document-covered when any supporting document is in the final
    evidence pool. A fact is span-covered when at least one annotated
    supporting span is fully contained in a retrieved Evidence range from the
    same filename. Span coverage is calculated only over facts that provide
    supporting_spans; unannotated facts are not counted as misses.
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
        raw_spans = fact.get("supporting_spans")
        matched_spans: list[dict[str, Any]] = []
        if raw_spans is not None:
            if (
                not isinstance(raw_spans, list)
                or not raw_spans
                or not all(
                    isinstance(span, dict)
                    and isinstance(span.get("filename"), str)
                    and span["filename"] in supporting_docs
                    and isinstance(span.get("char_start"), int)
                    and isinstance(span.get("char_end"), int)
                    and span["char_start"] >= 0
                    and span["char_end"] > span["char_start"]
                    for span in raw_spans
                )
            ):
                raise ValueError(f"fact {fact_id} must have valid supporting_spans")
            for supporting_span in raw_spans:
                if any(
                    retrieved.get("filename") == supporting_span["filename"]
                    and isinstance(retrieved.get("char_start"), int)
                    and isinstance(retrieved.get("char_end"), int)
                    and retrieved["char_start"] <= supporting_span["char_start"]
                    and retrieved["char_end"] >= supporting_span["char_end"]
                    for retrieved in evidence_spans
                ):
                    matched_spans.append(supporting_span)

        details.append(
            {
                "fact_id": fact_id,
                "covered": bool(matched_docs),
                "supporting_docs": supporting_docs,
                "matched_docs": matched_docs,
                "span_annotated": raw_spans is not None,
                "span_covered": bool(matched_spans) if raw_spans is not None else None,
                "matched_spans": matched_spans,
            }
        )

    total = len(details)
    covered = sum(item["covered"] for item in details)
    span_annotated = [item for item in details if item["span_annotated"]]
    span_covered = sum(item["span_covered"] is True for item in span_annotated)
    return EvidenceScore(
        required_facts=total,
        supported_facts=covered,
        unsupported_facts=total - covered,
        coverage_rate=round(covered / total, 3) if total else None,
        span_annotated_facts=len(span_annotated),
        span_supported_facts=span_covered,
        span_coverage_rate=(
            round(span_covered / len(span_annotated), 3) if span_annotated else None
        ),
        fact_details=tuple(details),
    )


def summarize_evidence(scores: Sequence[EvidenceScore]) -> dict[str, int | float | None]:
    """Aggregate fact counts, not per-question percentages."""
    total = sum(item.required_facts for item in scores)
    covered = sum(item.supported_facts for item in scores)
    span_total = sum(item.span_annotated_facts for item in scores)
    span_covered = sum(item.span_supported_facts for item in scores)
    return {
        "samples_evaluated": len(scores),
        "required_facts": total,
        "supported_facts": covered,
        "unsupported_facts": total - covered,
        "supporting_doc_coverage_rate": round(covered / total, 3) if total else None,
        "span_annotated_facts": span_total,
        "span_supported_facts": span_covered,
        "evidence_span_coverage_rate": (
            round(span_covered / span_total, 3) if span_total else None
        ),
    }
