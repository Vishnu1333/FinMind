"""Measure FinMind API latency (p50 / p95) against a running backend.

usage:
    FINMIND_TOKEN=<jwt> python scripts/perf/measure_latency.py [--base http://127.0.0.1:8000]
        [--runs 20] [--llm-runs 5] [--out report.json]

Dashboard endpoints, the assistant's deterministic path (privacy mode, so no
cloud call) and the assistant's default path (may call Gemini) are measured
separately. Network time to Gemini is part of the default-path number.
"""
import argparse
import json
import os
import statistics
import time
import urllib.request

DASHBOARD = [
    "/analytics/summary",
    "/analytics/cash-flow/daily",
    "/analytics/spending",
    "/transactions?limit=10",
    "/predictions/forecast?days=30",
    "/predictions/anomalies",
    "/intelligence-lab/summary",
]

SIMPLE_QUESTIONS = ["What is my current account balance?", "Show my last 5 transactions"]


def call(base, path, token, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method="POST" if body is not None else "GET")
    req.add_header("Authorization", f"Bearer {token}")
    if body is not None:
        req.add_header("Content-Type", "application/json")
    t0 = time.perf_counter()
    with urllib.request.urlopen(req, timeout=60) as r:
        payload = r.read()
        status = r.status
    ms = (time.perf_counter() - t0) * 1000
    return ms, status, payload


def pct(values, p):
    v = sorted(values)
    if not v:
        return None
    k = (len(v) - 1) * p / 100
    f, c = int(k), min(int(k) + 1, len(v) - 1)
    return round(v[f] + (v[c] - v[f]) * (k - f), 1)


def summarise(samples):
    return {"n": len(samples), "p50_ms": pct(samples, 50), "p95_ms": pct(samples, 95),
            "mean_ms": round(statistics.mean(samples), 1) if samples else None}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8000")
    ap.add_argument("--runs", type=int, default=20)
    ap.add_argument("--llm-runs", type=int, default=5)
    ap.add_argument("--out")
    args = ap.parse_args()
    token = os.environ["FINMIND_TOKEN"]

    report = {"base": args.base, "dashboard": {}, "assistant": {}}
    for path in DASHBOARD:
        call(args.base, path, token)  # warm-up (first-use model load is reported separately below)
        samples = [call(args.base, path, token)[0] for _ in range(args.runs)]
        report["dashboard"][path] = summarise(samples)

    det, providers = [], set()
    for i in range(args.runs):
        q = SIMPLE_QUESTIONS[i % len(SIMPLE_QUESTIONS)]
        ms, _, payload = call(args.base, "/assistant/chat", token, {"message": q, "privacy_sensitive": True})
        det.append(ms)
        providers.add(json.loads(payload).get("provider"))
    report["assistant"]["privacy_mode_simple"] = {**summarise(det), "providers": sorted(providers)}

    for label, q in [("default_simple", SIMPLE_QUESTIONS[0]),
                     ("default_open_question", "Explain why my expenses changed this month and what I should watch.")]:
        samples, providers = [], set()
        for _ in range(args.llm_runs):
            ms, _, payload = call(args.base, "/assistant/chat", token, {"message": q})
            samples.append(ms)
            providers.add(json.loads(payload).get("provider"))
        report["assistant"][label] = {**summarise(samples), "providers": sorted(providers)}

    text = json.dumps(report, indent=2)
    print(text)
    if args.out:
        with open(args.out, "w") as f:
            f.write(text + "\n")


if __name__ == "__main__":
    main()
