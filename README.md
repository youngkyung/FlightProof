# FlightProof

**Which gate can I trust?** A boarding pass says gate 12. Two delay reports arrive in reverse order, the gate moves to 21, and tomorrow’s flight has the same number. FlightProof matches the booked departure, explains the update and previews one alert. A traveler can ask a follow-up without triggering another alert.

**Future AGI Hacks · Track 04 · Customer support and experience**

[Watch Gate 12 or Gate 21? · 2 min 09 s](https://youtu.be/nA8HIuOkV5Q) · [English captions](docs/captions.srt) · [Sample decisions and trace](evidence.json)

The film uses English on-screen explanations and optional captions. The opening pairs AI-generated airport scenes from our promotional footage with a hi lobby iOS screen recording using a sample ticket. At 0:28 the film switches to FlightProof, an independent prototype using simulated flight XZ421. This repository contains only the prototype, its tests and supporting material.

Film music by ElectroAnimals, “Ambient Background Atmosphere” (Pixabay 591266).

## New after filming · check the reply

[Four slides](docs/FlightProof.pdf) · [Step-by-step exercise](docs/after-the-question.md) · [Scored replies](docs/replies.json)

Choose **08 → Boarding time → I can’t leave this gate**. The desk suggestion changes. Check tomorrow’s flight, then a valid boarding reply. Mark it answered. Try a correction and a conflict. A new time must be reviewed again. No request leaves the browser. A simulated reply is a new piece of evidence, never a guess based on the departure.

Checking each reply alone let **9 unsupported replies** through. Keeping the reply history let **0** through and showed all 12 eligible replies. This is one designed 16-step sequence repeated in Seoul, Madrid and New York. The film shows the earlier flight checks and fault injection. The new exercise runs in the demo below.

## Try it before installing anything

[Download the self-contained demo](https://github.com/youngkyung/FlightProof/raw/refs/heads/main/docs/index.html) and open it in a browser. On **08**, ask **What gate was on my ticket?** Then ask **Is gate 12 still correct?** The original ticket says 12. The latest valid report says 21. Ask **When does boarding start?** The agent withholds an unsupported answer and prepares a question you can show airport staff.

[Inspect the tests and their limits](docs/validation.md) · [Read the six-update replay](docs/sequence.json)

These additions follow the film. The browser runs the decision logic locally, even without a connection. The 36 reference checks and initial traces come from the Node run used to build the file. For new Future AGI traces and evaluations, run the project below.

## Run it locally

Use Node.js 22 or later and npm. The first installation downloads dependencies from npm. The app and tests run locally without API keys, accounts or airline connections.

```sh
git clone https://github.com/youngkyung/FlightProof.git
cd FlightProof
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run evaluate
npm run demo
node replay.js
node reply-evaluation.js
npm start
```

Open [the dashboard](http://127.0.0.1:4391) on the same computer. Stop it with Ctrl+C. To regenerate the portable demo, run `node server.js --web` and open docs/index.html. Both versions accept typed questions.

## Try the questions from the video

Start at **08 · Delayed twice, one alert**. XZ421 is scheduled for 00:10 in Seoul. The report issued at 14:51 UTC supersedes the 14:47 report even though it appears first in the list. The alert preview combines gate 21 and a new departure of 00:55.

| Video | Action | Expected behavior |
| --- | --- | --- |
| 0:14 | Watch the hi lobby iOS example | A sample ticket appears in the app, Home Screen widget and Lock Screen. |
| 0:28 | Switch to FlightProof case 08 | Match XZ421 from Seoul to Tokyo using the local departure. |
| 0:40 | Inspect the Future AGI trace | One matching service, two reports and one combined alert preview. |
| 0:48 | Ask “Is gate 12 still correct?” | Gate 21. No repeat alert. |
| 0:57 | Ask “What is my new departure time?” | 00:55 in Seoul. |
| 1:05 | Ask “What time do I board?” | Withhold the answer. A departure estimate cannot establish a boarding time. |
| 1:20 | Select **Inject wrong gate + duplicate alert** | The answer and event list both fail. At 1:29 restore the original output. |
| 1:35 | Compare cases 15 and 16 | A cancellation takes priority. The repeat produces no second alert. |
| 1:47 | Review the fixed evaluation | 15 responses and 21 expected abstentions across 36 cases. |

For additional cases, select **01** to reject tomorrow’s flight, **05** to try a missing flight number with two plausible services, or **12** to compare conflicting reports.

The FlightProof section shows the running dashboard with synthetic data. Each typed question in the server version makes a fresh local request and inherits the original turn’s memory. The flight query and the reply exercise have separate memory. Only the local reply exercise retains the traveler’s preference and response history for the selected case. The browser clears old answers on input and ignores a delayed response after the question or ticket changes. The fault switch compares two pre-evaluated outputs for the original question. It deliberately changes the answer and duplicates an event after the agent has run. The displayed trace always belongs to the unmodified decision.

## How it avoids unsupported answers

English intent guards separate boarding from departure, gate identifiers from flight numbers, and lookups from actions. A small IDF-weighted nearest-neighbor classifier handles additional wording. The agent requires a unique match on the route and local scheduled departure, checking the flight number when available. It compares issue times, rejects stale or conflicting evidence, and remembers prior state for deduplication. It never substitutes an old gate for a missing current gate. When the evidence is insufficient, it suggests a specific next check. The handoff is a recommendation to the passenger. No call, booking or notification leaves the process.

## Reproducible evaluation

| Test group | Count | What it measures |
| --- | ---: | --- |
| Fixed reference scenarios | 36 | Five comparisons per case, including date, ambiguity, delay, conflict and cancellation scenarios |
| Additional original tests | 12 | Mutations, state transitions, trace hygiene and deduplication |
| Follow-up regression tests | 63 | 57 question variants and six checks for ambiguous, stale, conflicting, missing or cancelled evidence |
| New questions about the original ticket and the current report | 24 | Is the traveler asking about the correct flight, location, time and source? |
| Additional safety checks | 9 | First alert, missing fields, other document times, cancellation, replay and board semantics |
| Structured replies | 48 | One 16-step sequence repeated in three time zones |
| Additional handoff checks | 8 | Traveler choice, correction, conflict, isolation and the comparison with memory disabled |
| Total | **200** | 111 in the filmed revision and 89 subsequent tests |

- [Future AGI Agent Learning Kit](https://docs.futureagi.com/docs/agent-learning-kit/evals) runs LocalEvaluator in strict mode. It checks intent, reason, flight, answer and the ordered alert list, including duplicates. The 36 fixed scenarios produced **180 matching fields**, with 15 supported answers and 21 expected abstentions. The dashboard counts only these 36 references. Unscripted questions have no automatic reference score.
- [Future AGI traceAI](https://github.com/future-agi/traceAI) records local decision events in an OpenTelemetry span. The in-memory exporter is cleared after every run. Trace IDs change between runs.
- The first public classifier passed 29 of the 63 targeted follow-up checks. The revised agent passed 63 after using those examples during development. This is a regression suite. Real customer resolution rates have not been measured.
- The system expects a structured ticket, a valid origin time zone, full report snapshots and unique service IDs. Reports older than 15 minutes are withheld. Estimates are bounded to 48 hours from the scheduled departure. The English classifier can misinterpret unfamiliar wording. There is no OCR, live airline feed or autonomous rebooking.

## Try a synthetic case of your own

```sh
node evaluate.js example.json
node demo.js --json
node --test support-phrasing.test.js
```

Use an array of cases with title, input and expected values as in example.json. Include ISO timestamps with Z or a numeric offset, an IANA time zone and a local departure in YYYY-MM-DD HH:mm format. Keep the reference answer independent of the agent input. A failed scenario returns a nonzero exit code. Use fictional records only.

## Recorded examples

![Local trace and the verified gate follow-up](docs/trace.png)
![Boarding time withheld because only the departure is known](docs/boarding.jpg)
![LocalEvaluator detects the incorrect answer and duplicate alert](docs/evaluation.png)
