# Designing a prediction worth replaying

Start with a mistake a learner might make. For example, someone who follows the cheapest first edge in *The free transfer* takes a journey costing ten. Someone who follows both legs of the other transfer gets the correct cost of three. Put both outcomes among the choices. Use the final sentence to explain the decision that separates them.

**Your name beside a stepwise algorithm challenge**  
Step Through shows your public handle beside the accepted exercise where learners make a prediction and follow the algorithm’s steps. The credit stays with that exercise and appears on your contributor page.

## Choose a slot

The item fixes the algorithm, exact size and exact result for its named property. These still apply. Its `spec.quality` adds four minimums. Each cell in the table gives **replay moves / variety**. A move is one frame produced by the shared algorithm runner. The second number measures a different feature in each family.

| Algorithm | Starter | Standard | Showcase | How to count variety |
| --- | --- | --- | --- | --- |
| Binary search | 3 / 2 | 4 / 3 | 4 / 4 | Different gaps between adjacent sorted values |
| Insertion sort | 8 / 4 | 18 / 5 | 42 / 7 | Different key values in the input |
| Breadth-first search | 8 / 3 | 10 / 4 | 15 / 4 | Different pairs of incoming and outgoing edge counts across vertices |
| Dijkstra | 6 / 3 | 9 / 4 | 12 / 5 | Different costs on edges the algorithm actually examines |
| Union-find | 4 / 2 | 6 / 3 | 10 / 4 | Runs of decisions that merge groups or find them already joined |
| Interval scheduling | 4 / 2 | 7 / 3 | 10 / 4 | Runs of decisions that select or skip an interval in finish order |

A run is an uninterrupted stretch of one outcome. Merge, merge, redundant, merge has three runs. The showcase trace gives the reader more chances to see the rule applied in different situations. Extra prose adds no moves.

| Requirement | Starter | Standard | Showcase |
| --- | ---: | ---: | ---: |
| Points | 1 | 3 | 6 |
| Distinct wrong answers grounded in the input | 1 | 2 | 3 |
| Minimum decision distance from a neighbour | 12% | 16% | 20% |

## Reading the three opening lessons

- **The free transfer.** At S the one-unit edge looks best. Its continuation costs nine, so this route costs ten. The direct edge quotes eight. The route via B costs three plus zero. Compare the three complete prices, then revisit the frame where the tentative goal distance changes.
- **Last through the door.** Lift 2, 3, 4 and 5 in turn. Each can go straight back into its original place. When 0 is lifted there are five larger keys to its left. Trace the hole back to index zero and count one shift per larger key.
- **Two ways to arrive.** A and B each have distance one. A first records T at distance two. B reaches T at the same distance, so T inherits a second approach while keeping a single place in the queue. Count the edges on either walk to answer the prediction.

## Checking a lesson locally

Choose an available item, read its illustrated brief and save a single lesson at its exact slot path. Run the following from the project root with the assigned filename.

```sh
node tools/desk-check/local.mjs lessons/a007.json
```

The success line begins with `ACCEPTED`. On rejection, compare the observed and required counts, revise the input or the distractors, and replay the trace. The [format guide](FORMAT.md) covers valid JSON, numeric ranges, the reference algorithms and the original copy rules.

## Give the wrong choices a reason

A grounded wrong choice is a different legal answer a reader could get by counting something else in this particular exercise. The checker removes the right answer and counts distinct matches from the following list. A number that occurs twice still supplies just one choice.

| Family | Quantities accepted as sources of distractors |
| --- | --- |
| Search | A probed index, the total probe count, or the number of values below the target |
| Sort | Any insertion’s shift count, all shifts combined, the final key’s landing index, or the shifts it would make if equal predecessors also moved |
| Breadth-first | A recorded distance, shortest-route count, number of vertices on a shortest walk, or number of vertices dequeued before the goal |
| Dijkstra | An examined edge cost or the full tentative journey cost offered by an examined edge |
| Union-find | Number of requests, redundant requests, vertices, final groups or members of any final group |
| Scheduling | Number of intervals, skips or distinct finishes, or the count selected by earliest start or by requiring a strict gap at each finish |

For scheduling, the earliest-start alternative breaks ties by earliest finish and permits touching. The strict-gap alternative keeps the official finish order. All four displayed answers must still satisfy the range in the [format guide](FORMAT.md).

## How different is the replay?

Write down the sequence of decisions made by the solver. Search records which side of the target each probe falls on, including equality. Sort records a shift count per insertion. Union-find and scheduling record the two possible outcomes of each request. Graph lessons record each visit and whether each edge first discovers a vertex, improves its cost, contributes an equal shortest approach or retains the old distance.

Count the fewest insertions, deletions and substitutions needed to turn one sequence into the other. Divide by the longer sequence, multiply by 100 and round down. Two identical replays score zero even if the inputs look different. The checker applies the larger applicable distance minimum to each pair in the same family. Original copy checks still apply, including graph relabelling and uniform rescaling of costs.

A file has at most 4,096 bytes and a trace at most 100 frames. Measuring array shifts takes at most 66 pair comparisons for 12 keys. Graph profiling examines at most 21 edges per frame and counts degree pairs for at most seven vertices. Scheduling adds two sorts and sweeps over at most twelve intervals. Union-find inspects at most twelve requests and seven final members. A distance comparison visits at most 100 × 100 cells using two rows of 101 numbers, for at most 32 other occupied slots on a fresh addition. CI checks a new submission against the slot limits and comparison collection from the trusted base checkout. The publication check reads its historical register from the project being built.

## Six practice files

Each pair meets the original slot’s exact size and property. Save your own input in the slot. To try a study directly without occupying it, use `node tools/desk-check/lesson.mjs test/fixtures/quality/a007.json`. A future neighbour may change the live distance verdict. The test suite keeps its calibration references fixed.

| Tier | Passing study | What the shortcut misses |
| --- | --- | --- |
| Starter | [Two fares below the express](../test/fixtures/quality/a007.json) makes a journey of 5 + 2 compete with a direct fare of 9. Its three wrong choices are all real costs. | [Equal legs](../test/fixtures/quality/a007-lazy.json) puts 3 on each transfer leg and 8 on the express. The saving is correct, but two distinct costs fall one short. |
| Standard | [Room at the bell](../test/fixtures/quality/a019.json) lets three bookings start at the preceding finish. Its seven decisions form six runs, so the reader sees the boundary tested repeatedly. | [Grouped decisions](../test/fixtures/quality/a019-lazy.json) takes four bookings and then skips three. It has two runs where the slot requires three. |
| Showcase | [The last long crossing](../test/fixtures/quality/a029.json) distributes 38 shifts across eleven insertions. The final key moves eight times. Five and seven are earlier shift counts, and three is the final landing index. | [Adjacent guesses](../test/fixtures/quality/a029-lazy.json) keeps the same row and correct answer but offers 9, 10 and 11. None of those three choices is grounded. |

## Historical lessons

The base branch records six original lesson IDs and their SHA-256 digests in [desk/legacy.json](../desk/legacy.json). The publication check recognises the original bytes for those IDs and still checks their format, answers, slot property and exact-copy rules. A newly submitted file faces the current floor even at a previously occupied slot. The six original lessons continue to count as neighbours. The five-cell far-end search in the format guide is reserved under the original ranking equivalence.
