# Research Agent Evaluation Dataset

This directory contains the dedicated regression dataset for the real Research Agent. It is separate from the RAG retrieval-only dataset under `services/api/eval/questions.jsonl`.

## Files

- `questions.jsonl`: fixed, human-annotated baseline scenarios.
- `bad_cases.json`: reviewed regression cases admitted only after sanitization and root-cause review.
- `bad_cases.py`: validates the Bad Case admission contract.
- `dataset.py`: deterministic dataset selection for local and GitHub Actions runs.
- `run.py`: invokes the production Research Agent implementation and evaluates its evidence trajectory.
- `abstention.py`: classifies correct abstentions, evidence leakage on no-answer cases, and premature stops on answerable cases; it reports answerable stop-evaluation coverage, and breaks down skipped cases by stop reason.

## Current baseline

The baseline contains 11 scenarios (`a1`–`a11`) over the checked-in evaluation corpus. It includes 10 answerable scenarios and one no-answer / abstention scenario (`a11`) asking about the 2026 FIFA World Cup, a topic absent from the corpus. Answerable samples annotate expected supporting documents, acceptable tool families where appropriate, and (for fact-annotated cases) required facts and source spans.

The dataset is intentionally not prescriptive about one exact tool sequence. Different valid research paths should pass when they retrieve the required evidence without violating sample constraints.

The Bad Case registry is initially empty. Do not invent incidents to populate it. Add a case only after a real Trace, user report, or reproducible manual scenario has been sanitized, reproduced, and reviewed.

## Sample contract

A baseline sample uses fields such as:

```json
{
  "id": "a1",
  "question": "Research question",
  "expected_docs": ["guide.md"],
  "allowed_tools": ["search", "read_section"],
  "max_tools": 4,
  "tags": ["multi_step"],
  "required_facts": [
    {
      "id": "a1-f1",
      "fact": "A verifiable expected fact",
      "supporting_docs": ["guide.md"],
      "supporting_spans": [
        {
          "filename": "guide.md",
          "char_start": 100,
          "char_end": 140,
          "quote": "Exact source text"
        }
      ]
    }
  ]
}
```

For a legitimate no-answer case, use `should_abstain: true` and `expected_docs: []`. The initial retrieval must return no evidence after the configured relevance gate, and the Agent must finish with an empty evidence pool. Ordinary answerable cases must declare at least one expected document. Do not use a merely difficult or weakly documented question as an abstention case.

## Judge calibration

`judge.py` defines the optional four-dimension LLM Judge. It is not part of the default run and must be explicitly enabled with `--judge`; this adds answer-generation and Judge model usage.

`judge_calibration.json` is an initially empty human-calibration template. After independently rating a sample and obtaining its Judge result, add a record with `sample_id`, `human_scores`, and `judge_scores`. Each score object must contain `correctness`, `completeness`, `faithfulness`, and `citation_accuracy`, each an integer from 1 to 5.

Run the deterministic comparison from `services/api`:

```bash
uv run python -m eval.agent.calibration eval/agent/judge_calibration.json
```

The report provides exact agreement, within-one agreement, and mean absolute error per dimension. It intentionally does not produce a combined score. The template is empty until humans provide ratings and a real Judge run has been explicitly authorized; do not invent calibration data.
## Local execution

Run from `services/api`:

```bash
uv run python -m eval.agent.run --dataset baseline --max-samples 3 \
  --output-dir artifacts/research-agent-eval
```

This executes the real Research Agent and therefore calls the configured LLM. Index construction may also call the configured embedding provider. It is not a free unit test.

Use `--dataset baseline|bad_cases|all` to select the dataset. `--max-samples` selects the first N samples in stable file order. A selected empty Bad Case dataset fails before connecting to MongoDB or calling a provider.

## Abstention report

The run report includes an `abstention` section with:
- correct abstentions: a no-answer case ends naturally with an empty evidence pool;
- abstentions with evidence: a no-answer case unexpectedly accumulates evidence;
- abstentions not completed: no evidence is present, but the Agent does not finish naturally;
- premature stops: an answerable case naturally finishes while expected evidence is still missing.

These are evidence / trajectory metrics only. They do not determine whether the final natural-language answer actually answered the question. That requires answer generation and semantic evaluation; do not infer answer quality from an empty evidence pool or a successful stop decision.
