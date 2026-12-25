# Which gate should a traveler trust?

A traveler reads **12** from a ticket while the departure board shows **21**. Both numbers can be accurate answers to different questions. A reply about the wrong airport or an unsupported boarding time could send someone the wrong way.

[Open the project](../README.md) · [Download the browser demo](https://github.com/youngkyung/FlightProof/raw/refs/heads/main/docs/index.html) · [Inspect the checks](../scope.test.js)

## 1. Ask the same questions before and after the change

Use case 08. Each question starts from the same first answer. The agent does not combine unrelated follow-ups. The comparison below scores the answer alone, with an empty answer required for unsupported questions.

| Example | [Filmed revision](https://github.com/youngkyung/FlightProof/tree/97f0d846b54fbc5105b0a0085a876a85118dc543) | Revised agent |
| --- | --- | --- |
| What gate was on my ticket? | 21 | 12, labelled original |
| Is gate 12 still correct? | 21 | 21, latest report |
| What is the scheduled departure time? | 00:55 | 00:10, original schedule |
| What is my new departure time? | 00:55 | 00:55, latest report |
| What is my gate at JFK? | 21 | Withheld. This booking departs from ICN. |
| What time do I board? | Withheld | Withheld with a question for airport staff, never sent |

The first five examples above are in the 24-question comparison. The last is a separate example from the film.

| Outcome on 24 targeted questions | Before | After |
| --- | ---: | ---: |
| Answer matched | 5 | 12 |
| Correctly withheld | 3 | 12 |
| Withheld a supported answer | 2 | 0 |
| Wrong or unsupported answer returned | 14 | 0 |

We selected these examples to expose known problems and used them to improve the code. **8/24 to 24/24 measures repairs on these questions.** It cannot estimate how often the agent will be right for a new traveler. Airport names, partial flight numbers, multiple questions at once and unfamiliar paraphrases can still lead to errors or conservative refusals.

## 2. Follow one fictional trip through six updates

Run `node replay.js`. The reference decisions are fixed in [the replay](../replay.js). Each preview is compared with a policy that would show every arriving message.

| Received in Barcelona | What arrived | What the traveler should see |
| --- | --- | --- |
| 09:12 | C7 and a new departure at 11:05 | One combined preview |
| 09:13 | B12 issued at 09:08, older than the 09:11 update | No preview. Do not reverse the change. |
| 09:14 | The same C7 update again | No preview |
| 09:17 | A newer report confirms B12 | A new B12 preview |
| 09:19 | Cancellation | One cancellation preview |
| 09:20 | Repeated cancellation | No preview |

Forwarding all six produces one obsolete and two redundant messages. FlightProof produced the three expected previews, including the valid return to B12. No push notification was delivered. [See every expected and actual field](sequence.json).

## 3. Can a public schedule be matched without inventing a gate?

**[Flight data from Avinor.](https://www.avinor.no/)** [Provider information](https://partner.avinor.no/en/services/flight-data/)

We read two departure board exports. The script constructs ticket-shaped questions from eligible direct departure rows, using local time in Europe/Oslo. It tests consistency against the same export. It has no passenger tickets, no independent source of truth and no connection to a live airline system. The board update time is a proxy for freshness. Individual gate reports can be older.

| Board | Rows used / total | At the board timestamp | Using the actual retrieval time |
| --- | ---: | --- | --- |
| Oslo (OSL) | 113 / 114 | 113 matching gates | 113 returned, board age about 8 min |
| Bergen (BGO) | 22 / 25 | 5 matching gates and 17 withheld for missing gates | All 22 withheld, board age about 55 min |

Oslo was stamped 25 Dec 2026 00:11:11 UTC and retrieved at 00:19:37. Bergen was stamped 24 Dec 23:32:27 UTC and retrieved on 25 Dec at 00:27:23. Times are shown to whole seconds. Four rows with intermediate stops were excluded. No feed files or passenger records are included.

- Change each query to the next day while leaving the board fixed. A first match by flight number alone would give a gate for 118 of 135 mismatched queries. FlightProof withheld all 135.
- Replay each unchanged row. There were no duplicate previews. Advance the clock to 15 minutes and one second after the board update. All 135 answers were withheld.
- Run `python3 board_check.py path/to/departures.xml 2026-12-25T00:19:37Z` with your own local Avinor departure export and **its own retrieval time**. Requires Python 3.10+, the Europe/Oslo time zone database and the Node dependencies. The counts depend on the snapshot. The script treats a listing as evidence of the displayed gate only. It cannot confirm on-time operation.

## 4. Check a reply after a handoff

[Try the seven replies](after-the-question.md). An explicit correction reopens the case. Hiding history lets 9 unsupported replies through on the same 48 test steps.

## How to interpret the tests

`npm test` runs 200 regression tests. `npm run evaluate` separately checks 36 fixed synthetic cases on five fields each through Future AGI LocalEvaluator. These 36 are part of the test suite. The board exercise and targeted comparison do not add independent accuracy claims. Before deployment we would need fresh passenger questions, separately labelled tickets and carrier updates, plus measurements of wrong answers, missed changes and unnecessary refusals.
