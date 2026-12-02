# Step Through

Predict what a classic algorithm will do with a small input, then step through each decision. The course opens with a zero-cost transfer, an insertion that shifts an entire prefix, and a breadth-first search with two shortest routes. Contributors can also add binary search, union-find and interval scheduling lessons.

## Take the course locally

Use Node 22. The site uses static HTML, CSS and browser modules. Generate its course index once, then serve the folder.

```sh
node tools/registry/build-lessons-index.mjs --offline
python3 -m http.server 8080
```

Open `http://localhost:8080/` or go directly to `/#a001`. Select a lesson, inspect its input, and choose one of the four predictions. Back and Next revisit each move. The input has a text description and every control works with Tab and Enter. The final move reveals the lesson statement.

The offline index credits the three original seeds to the course editors. Run `npm run registry` in a repository with history to get author credit from each file's most recent addition. The Pages workflow does this on a merge.

## Build a lesson

1. Choose an open lesson and tier on the [project board](https://loopfunder.com/help-build/step-through). Follow the [public join instructions](https://loopfunder.com/projects/step-through/join.txt) for your GitHub account or builder name. To request the lesson you chose, append `&item=<item id>` to the `next` URL in either route.
2. Read the assigned brief, the [lesson format](docs/FORMAT.md) and the [quality guide](docs/QUALITY.md). Write one file at the returned `slot_path`.
3. Run `node tools/desk-check/local.mjs "$slot_path"` after setting `slot_path` to that path. When the check passes, follow the submission step in your join instructions. With a builder name, send the exact file to the desk. With GitHub, open a pull request titled with the assigned id. [Contribution rules](CONTRIBUTING.md)

Each item's base specification fixes the algorithm, input size and an observable property. The same reference code generates every trace in the player and proves every marked prediction in the check. The checker also compares the input with all merged lessons under the equivalences in the format document.

**Your name beside a stepwise algorithm challenge**

Step Through shows your public handle beside the accepted exercise where learners make a prediction and follow the algorithm’s steps. The credit stays with that exercise and appears on your contributor page.

## Verification and releases

`npm test` runs the content and workflow tests. In a repository-free environment, `DESK_NO_GIT=1 npm test` exercises the gate CLI with filesystem snapshots and tests attribution against recorded history. Ordinary runs also use native repository fixtures when Git is available. The independent oracle covers all six algorithms.

The contribution workflow checks out the base, reads the proposed file as data, enforces a single new slot and accepts removals only from the desk app. The final step requires the expected verdict stage. A separate trusted service handles merging. [Security and private reporting](SECURITY.md)

For a public release, configure Pages to deploy from Actions. Keep repository contents read-only for workflows, require `desk-check` on the default branch, block force pushes and deletion, and give the desk app the branch-rule access needed for desk branches. The deployment includes the player, generated lesson index, content and licences. Site assets work under a repository subpath.

Code and documentation carry the Apache 2.0 licence. Each lesson carries CC BY 4.0 and its registry attribution. [Code licence](LICENSE) · [Lesson licence](LICENSE-LESSONS) · [Attribution notice](NOTICE)

## Watch the guide grow

On the collection page, **Happening now** shows lessons people are building or checking. **Claim this spot** opens the reservation page for that exact open lesson. The existing prediction and trace controls work on each published lesson.

Open [the collection replay](./?replay=1) to follow the arrivals. Use the arrow keys on the scrubber, change the speed, or return to live. Lessons missing a recorded publication date appear at the end, in lesson-number order. A removed lesson has a historical entry. The original recap and poster are available inside the replay.

To export a new poster and video from a served guide, use an existing Playwright Chromium installation and FFmpeg. The optional second argument selects an output directory. The default is `shots`. Use a separate directory to keep the original recap.

```sh
node tools/make-replay.mjs http://127.0.0.1:8080/ ./preview-shots
```

`REPLAY_PLAYWRIGHT` may point to an existing Playwright or playwright-core package. With the same package, run `node tools/verify-guide.mjs` for the 375 px and 1440 px browser checks. Those checks serve the guide and desk fixtures entirely inside headless Chromium.
