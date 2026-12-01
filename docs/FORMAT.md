# Write a Step Through lesson

Your contribution is one UTF-8 JSON file at the exact `slot_path` in your item. A lesson asks the reader to predict an integer from a small input. The player supplies the wording and constructs each move itself. Read your item's `spec` in `desk/items/<id>.json` before designing the input.

## The file shape

```json
{
  "id": "a004",
  "algorithm": "binary-search",
  "title": "The far end",
  "statement": "The uppermost value stays in the search window until the final probe.",
  "input": {"values": [2, 5, 8, 11, 14], "target": 14},
  "question": {"kind": "last-probe", "answers": [2, 3, 4, 0], "correct": 2}
}
```

This five-cell example illustrates the file format. Its constant gap of three falls below the starter minimum of two distinct gaps, and its ranked input is reserved. The [quality guide](QUALITY.md) gives passing and rejected examples for all three tiers. Use the open slot and filename assigned to you when running the check.

```sh
node tools/desk-check/local.mjs lessons/a004.json
```

The result includes the id, algorithm, size, verified property and number of moves. The PR title is the id. CI also checks the file is new on base and is the only change. A local check at a slot path excludes that path itself from the copy scan, allowing editors to recheck seeds in place.

## File rules

| Field | Rule |
|---|---|
| `id` | Exactly the filename stem, a001 through a033. The first three are seeds. |
| `algorithm` | One identifier in the table below, exactly matching the base item. |
| `title` | 1–60 ASCII characters. Begin with a letter or digit. Use letters, digits, spaces, commas, apostrophes or hyphens. No trailing space. |
| `statement` | One sentence of up to 180 ASCII characters and at least four space-separated words containing letters. Start with an uppercase letter. Use the title alphabet, followed by one final period immediately after a letter or digit. It appears at the end of the trace. |
| `input` | Exactly the keys defined for the chosen algorithm. |
| `question` | Exactly `kind`, `answers`, `correct`. The kind selects the fixed question in the table. Provide four distinct integers in displayed order. Correct is the **zero-based index** of the computed answer. |

All fields are required. Extra fields, contributor-supplied traces, annotations or author handles fail. File limit 4,096 bytes including whitespace. Use strict JSON without a BOM, NUL, duplicate keys, or trailing data. Maximum nesting is four containers including the top object. The keys `__proto__`, `prototype` and `constructor` are forbidden. Write numbers as plain integers. Fractions, exponents, negative zero, leading zeroes and non-finite numbers fail. JSON escapes in strings decode before validation. Values, answers and indexes are numeric, never strings.

## The six inputs

| Algorithm | Exact input | Size in the item | Prediction kind and computed answer |
|---|---|---|---|
| `binary-search` | `{"values":[2,5,8,11,14],"target":14}` | 4–12 values | `last-probe` · zero-based index of the last middle value examined, including unsuccessful searches |
| `insertion-sort` | `{"values":[2,5,1,4]}` | 4–12 values | `last-shifts` · number of earlier values moved right when inserting the final key |
| `bfs` | `{"start":"S","goal":"T","edges":[["S","A"],["S","B"],["A","T"],["B","T"]]}` | 3–7 distinct vertices | `hops` · minimum number of edges from start to goal |
| `dijkstra` | `{"start":"S","goal":"T","edges":[["S","T",3],["S","A",0],["A","T",1]]}` | 3–7 distinct vertices | `cost` · minimum sum of edge costs from start to goal |
| `union-find` | `{"pairs":[["A","B"],["C","D"],["B","C"],["A","D"]]}` | 4–12 ordered requests | `merges` · number of requests that combine two previously separate groups |
| `interval-schedule` | `{"intervals":[[0,4],[1,2],[2,5],[5,6]]}` | 4–12 intervals | `selected` · number of intervals selected by earliest finish time |

**Search and sort.** Array values and the search target are integers from −99 through 99. Binary search requires strictly increasing values. Start with inclusive bounds 0 and length minus one. Probe the lower middle of an even window, stop on equality and otherwise discard the middle and one side. Insertion sort works left to right. Lift a key, shift strictly larger predecessors right, then place the key. Ties keep their order.

**Directed graphs.** Vertices are single uppercase ASCII letters. Endpoints must differ. Use 2–21 distinct directed edges, without parallel edges or directed cycles. The distinct start and goal must occur in the graph. Every vertex must lie on a directed route from start to goal. Edge order has no meaning. BFS uses a FIFO queue, makes one queue entry per vertex, and adds route counts when another edge attains the same shortest distance. Dijkstra requires a direct start-to-goal edge. Each weight is an integer from 0 through 30, including zero. Settle the vertex with least tentative cost, breaking ties by letter. Both algorithms inspect outgoing edges by destination letter and stop upon taking the goal from the frontier.

**Union-find.** Use 3–7 vertices named as above. Each unordered pair appears at most once and has two different endpoints. Initially each vertex is alone. Process requests in their listed order, attaching the second root to the first when different. The player shows the resulting groups.

**Intervals.** Use distinct integer pairs with 0 ≤ start < end ≤ 99. Treat each as half-open. Intervals may touch. Process by increasing end, breaking ties by earlier start. Select an interval when it starts at or after the end of the last selection.

**Answer limits.** Choices start at zero. Their upper bound is size minus one for search, sort and BFS, 30 for Dijkstra, or size for union-find and scheduling. Every official item allows at least four different choices. Exactly one must equal the reference result.

## What the item asks you to prove

`size` is exact. The base item also sets one `property` and an integer `target` that the result must equal. Never include the spec in the lesson.

| Property | Exact judgement |
|---|---|
| `deep-hit` or `deep-miss` | The requested outcome takes floor(log₂(size)) + 1 probes, the maximum for this midpoint rule. Target is 1. |
| `shifts` | Count all right shifts across the entire insertion sort. The question only asks about the last insertion. |
| `routes` | Count different shortest start-to-goal paths. All BFS items ask for at least two. |
| `saving` | Subtract the cheapest total cost from the weight of the direct edge. |
| `redundant` | Count requests whose endpoints already share a root. |
| `skips` | Count intervals rejected by earliest-finish scheduling. |

The checker caps the trace at 100 moves and rejects exhausted size or work budgets. Each graph has at most seven vertices. Every solver pass works on the bounded input above.

## Which inputs count as copies

Copies are compared within the same algorithm against all merged lessons, ignoring title, statement, question, answer order and id.

- For arrays, replace all distinct values by sorted ranks. Preserve sequence order and equalities. For binary search, include the target in the same ranking. Changing magnitudes while keeping every comparison gives the same lesson.
- For graphs, test every bijection of intermediate vertices with start and goal fixed in their roles. Ignore edge order and preserve direction and all ratios between costs. A uniform positive change of cost units counts as a copy. Zero costs stay zero. Different tie-break labels can change the trace order and still count as a copy. Comparison is exact, with at most 120 intermediate labellings.
- For union-find, preserve request order and ignore endpoint orientation. A consistent one-to-one renaming of vertices gives the same lesson.
- For scheduling, rank all times together and sort the interval pairs. This ignores input order, time origin and spacing while preserving equality and relative order of endpoints.

## Design a good prediction

Work out the result on paper first. Choose a small case where an appealing shortcut gives a different answer. For a weighted route, a cheap first edge can lead to an expensive continuation. For scheduling, compare earliest start to earliest finish. Use those calculations for distractors. Describe the reason in your final sentence and keep the title free of spoilers. A program can verify the arithmetic. A reader judges whether the lesson explains something worth learning.
