import sys, os

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["DEEPEVAL_TELEMETRY_OPT_OUT"] = "YES"
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

import json
from deepeval import evaluate
from app.rag import chat_for_eval, Principal
from deepeval.test_case import LLMTestCase
from deepeval.metrics import ContextualPrecisionMetric, ContextualRecallMetric
from pydantic import BaseModel
from deepeval.models import OllamaModel
from deepeval.evaluate.configs import AsyncConfig, DisplayConfig


#set default model Groq
THRESHOLD = 0.7


user_data = Principal(user_id='99826d73-662d-4470-9df1-cb6a9c34b9b2', category='employee', role='employee', name='nihal tiwari', groups=['hr'])

data = json.load(open("test/dataset.json", encoding="utf-8"))

cases = []
for g in data["goldens"]:
    answer, chunks = chat_for_eval(p=user_data, question=g["input"], history=[])
    cases.append(LLMTestCase(
        input=g["input"],
        actual_output=answer,
        expected_output=g["expected_output"],
        retrieval_context=[chunks],
        metadata={'doc_type': g["id"]}
    ))


metrics = [ContextualPrecisionMetric(threshold=THRESHOLD, include_reason=True), 
           ContextualRecallMetric(threshold=THRESHOLD, include_reason=True)]

results = evaluate(cases, metrics, 
                   display_config=DisplayConfig(verbose_mode=True),
                   async_config=AsyncConfig(max_concurrent=2, throttle_value=2))

readable_report = []

for test_result in results.test_results:
    metrics_summary = {}
    for m in (test_result.metrics_data or []):
        metrics_summary[m.name] = {
            "score": round(m.score, 2) if m.score is not None else None,
            "passed": m.success,
            "reason": m.reason
        }

    readable_report.append({
        "doc_type": test_result.metadata.get("doc_type") if test_result.metadata else "unknown",
        "overall_passed": test_result.success,
        "question": test_result.input,
        "expected_answer": test_result.expected_output,
        "ai_answer": test_result.actual_output,
        "metrics": metrics_summary,
        "retrieved_chunks": test_result.retrieval_context
    })



with open("eval_report_preci_recal.json", "w", encoding="utf-8") as f:
    json.dump(readable_report, f, indent=4, ensure_ascii=False)

print("Report saved to eval report.json")