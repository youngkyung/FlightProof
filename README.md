# FlightProof

**Which gate can I trust?** A passenger sees gate 12 on a ticket. Two delay reports arrive out of order, and tomorrow's flight has the same number. FlightProof checks the specific departure, returns the latest supported answer and previews one consolidated alert. If the evidence conflicts, the passenger gets a next step.

**Future AGI Hacks · Track 04 · Customer support and experience**
[Watch the 2 min 22 s screen recording](https://drive.google.com/file/d/1YpqXDdc2LFcoNm2v54Ui1W4kkOzwH7QT/view) · [Sample trace and evaluation](evidence.json)

## Reproduce the demo

Install Node.js 22 or later and npm. No credentials, hosted services or airline connections are needed. The first install downloads dependencies from npm.

```sh
git clone https://github.com/youngkyung/FlightProof.git
cd FlightProof
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run evaluate
npm run demo
npm start
```

Open http://127.0.0.1:4391 on the same machine. Stop the server with Ctrl+C. A local file version without free-text follow-ups can be generated with `node server.js --report`. Open the resulting FlightProof.html in a browser.

1. Start at case 08. Flight XZ421 from ICN to NRT is scheduled at 00:10 Seoul time. The 14:51 UTC report wins over the 14:47 UTC report. Check the combined gate 21 and 00:55 update.
2. Ask “Which gate should I go to?” The API replays the initial decision and feeds its memory into a second call. The answer is 21, with zero new alerts. Each follow-up starts from the same first turn.
3. Select **Inject wrong gate + duplicate alert**. The answer and events checks both fail. Restore the original output. The trace always describes the original run.
4. Compare cases 05, 12 and 15. Ambiguous matches and contradictory reports trigger a handoff suggestion. Cancellation overrides a gate answer. Case 16 suppresses a repeat cancellation.

## What runs

The small English intent classifier in agent.js uses IDF-weighted nearest neighbours over example utterances. It routes a request to gate, status, departure time or alert checks. It abstains on weak matches, selected conflicting intents and unsupported actions. It cannot change a booking.

**Preventing unsupported answers.** The agent joins the ticket to a unique service by route, optional flight number and scheduled departure in the origin time zone. It checks carrier timestamps against the simulated clock, rejects stale or conflicting evidence and never fills a missing live gate from the printed value. Previous values are retained for duplicate suppression only. Cancellation takes priority. Unknowns produce a reason and a recommended action. No handoff message or alert leaves the process.

- **Evaluation.** [Future AGI Agent Learning Kit](https://docs.futureagi.com/docs/agent-learning-kit/evals) runs LocalEvaluator in strict mode. The equals metric compares intent, reason, flight, answer and the ordered array of alerts including multiplicity. Any failed field fails the case. References stay outside the agent input. The suite deliberately corrupts answers and events to demonstrate detection.
- **Observability.** [Future AGI traceAI](https://github.com/future-agi/traceAI) FITracer records decision events in a local OpenTelemetry span. Each trace is exported to memory and cleared after reading. The dashboard shows the actual events and a trace ID prefix. There is no cloud exporter. The recording shows the local dashboard running against synthetic inputs. Trace IDs change on every run.
- **Evidence.** The fixed suite has 36 scenarios and 180 field comparisons. The reference run produced 15 verified answers and 21 abstentions. The 48 tests include those 36 scenarios and 12 additional checks. These hand-authored cases include adversarial examples and cannot estimate production performance. Follow-up questions are not automatically labelled.
- **Limits.** Simulated full snapshots only, a 15-minute freshness cutoff and a 48-hour estimate bound. An upstream system must supply a valid structured ticket, origin time zone and unique service IDs. The classifier is deliberately narrow and can misread unfamiliar language. There is no OCR, live airline integration, user account or notification delivery.

## Run your own synthetic case

```sh
node evaluate.js example.json
node demo.js --json
```

Use an array of objects containing title, input and expected as in example.json. Use ISO timestamps with Z or an explicit offset, an IANA time zone and a local ticket date in YYYY-MM-DD HH:mm format. Supply independent expected values. A failing case sets a nonzero exit code. Only use synthetic records. Never commit credentials or passenger information.

## Local run in the demo

These screenshots come from the recorded browser run. At 0:17 the operator asks which gate to use. The server answers the follow-up in a new trace and returns zero new alerts. At 0:49 the dashboard displays the deliberately corrupted output. At 1:02 the original passes again. At 1:27 a question about an ambiguous ticket gets no gate.

The dashboard computes the five reference checks for both the original and corrupted outputs at page load. The fault button switches between these evaluations. Each typed question triggers a fresh local agent call. The reference checks apply to the original test question only.

![Local traceAI events from the delayed flight](docs/trace.png)
![LocalEvaluator flags a wrong answer and duplicate alerts](docs/evaluation.png)
