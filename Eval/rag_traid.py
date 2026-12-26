# pip install -U deepeval
# export OPENAI_API_KEY=...
# python test_rag_triad.py
import os
os.environ["LANGSMITH_TRACING"] = "false"

from deepeval import evaluate
from deepeval.metrics import (
    AnswerRelevancyMetric,
    ContextualRelevancyMetric,
    FaithfulnessMetric,
)
from deepeval.test_case import LLMTestCase
import json
from app.rag import chat_for_eval, Principal

#set default model Groq

user_data = Principal(user_id='99826d73-662d-4470-9df1-cb6a9c34b9b2', category='employee', role='employee', name='nihal tiwari', groups=['hr'])

data = json.load(open("test/dataset.json", encoding="utf-8"))


THRESHOLD = 0.7

def main():

    test_cases = []
    for g in data["goldens"]:
        answer, chunks = chat_for_eval(p=user_data, question=g["input"], history=[])
        test_cases.append(LLMTestCase(
            input=g["input"],
            actual_output=answer,
            retrieval_context=[chunks],
            metadata={'doc_type': g["id"]}
        ))

    metrics = [
        # 1. Context relevance: query <-> retrieved context
        ContextualRelevancyMetric(threshold=THRESHOLD, include_reason=False),
        # 2. Groundedness: retrieved context <-> answer
        FaithfulnessMetric(threshold=THRESHOLD, include_reason=False),
        # 3. Answer relevance: query <-> answer
        AnswerRelevancyMetric(threshold=THRESHOLD, include_reason=False),
    ]

    results = evaluate(test_cases=test_cases, metrics=metrics)

    readable_report = []

    for test_result in results.test_results:
        metrics_summary = {}
        for m in (test_result.metrics_data or []):
            metrics_summary[m.name] = {
                "score": round(m.score, 2) if m.score is not None else None,
                "passed": m.success,
                # "reason": m.reason
            }

    readable_report.append({
        "doc_type": test_result.metadata.get("doc_type") if test_result.metadata else "unknown",
        "overall_passed": test_result.success,
        "question": test_result.input,
        "ai_answer": test_result.actual_output,
        "metrics": metrics_summary,
        "retrieved_chunks": test_result.retrieval_context
    })

    with open("eval_report_rag_traid.json", "w", encoding="utf-8") as f:
        json.dump(readable_report, f, indent=4, ensure_ascii=False)

    print("Report saved to eval report.json")



if __name__ == "__main__":
    main()