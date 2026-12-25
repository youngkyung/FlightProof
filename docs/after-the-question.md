# When does boarding start?

**Case 08, Seoul.** The flight report confirms gate 21 and a delayed departure at 00:55. It never provides a boarding time. A plausible answer such as "half an hour earlier" could be dangerously wrong. FlightProof asks for exactly the missing fact.

[Open the project](../README.md) · [Read the reply log](replies.json) · [Inspect the input and reference labels](../reply-evaluation.js) · [See the four slides](FlightProof.pdf)

## Try this in the browser

Run the local server or open the self-contained file from the README. Select **08** and **Boarding time**. Under **How can you ask?**, choose **I can’t leave this gate**. The next step changes from visiting a desk to seeking a written answer without leaving. Try **Current gate** and return to **Boarding time**. That choice persists for this ticket only. Reset the conversation or switch cases to clear it.

Select each simulated reply, then press **Check reply**.

| Reply | What to look for |
| --- | --- |
| Tomorrow’s flight | Same flight number, wrong booked date. No time is accepted. |
| Departure only | 00:55 is still a departure time. No boarding time is inferred. |
| Boarding reply | The simulated staff reply explicitly says 00:25 local. Only the traveler can mark it answered. |
| Same reply again | The acknowledgment is preserved. No new alert is generated. |
| Corrected reply | 00:31 supersedes 00:25. The previous acknowledgment no longer applies. |
| Conflicting reply | A second value with the same issue time blocks both. Replaying just one side cannot settle the conflict. |
| Newer confirmation | A later report resolves the tie. The traveler can now mark it answered. |

The staff replies are local fixtures. **No staff member is contacted.** Only structured replies with an explicit boarding start, matching scheduled leg and eligible timestamp are supported. The source field is a test label, not authenticated identity. Verification assumes the stated source is trustworthy. The demo has no access to an airline inbox. Only case 08 exposes this interactive exercise. The reply cannot change a booking, overwrite a ticket or dispatch a message.

## Why keep the earlier reply?

Run `node reply-evaluation.js` for a fresh Future AGI traceAI run and LocalEvaluator checks. All three policies see the same 16 steps for each of three origin time zones. The two simpler policies are diagnostic baselines. One filters on flight number and field alone. The other runs exactly the same checks but forgets prior replies. The comparison counts decisions to show an unsupported value, even when that value happens to agree with a previous answer.

| Policy | Unsupported displays / 36 holds | Missed / 12 eligible replies |
| --- | ---: | ---: |
| Number and field only | 30 | 0 |
| Check each reply in isolation | 9 | 0 |
| Check against the reply history | 0 | 0 |

The difference between 9 and 0 comes from three events on each route. An older reply returns, two replies share an issue time but disagree, and one side of the disagreement returns. The fourth test, a later confirmation, protects against simply refusing everything. Repetition is intentional. These are **three time-zone variants of one sequence**, not 48 independent passenger journeys.

The 48 decisions match 240 reference fields. Each comparison scores intent, reason, flight, answer and ordered alerts through Future AGI’s local evaluator. The acknowledgment is asserted separately in code. The reply check never emits another flight alert. The browser runs the same reply checks locally. Fresh evaluation spans come from the Node script, not browser clicks.

The original 36 questions include 15 direct answers and 21 intended holds. Neither that split nor the 12 eligible reply steps measure customer resolution. Next, an airline partner could label unseen questions, compare correct first answers, repeat contacts and unhelpful escalations, and stop on a wrong-flight instruction. No production benefit is claimed.
