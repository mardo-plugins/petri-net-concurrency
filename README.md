# Petri Net Studio

Fire transitions, find a shortest path to a deadlock, and check exact conservation laws in Markdown. Mardo 1.2.8+ · API v1 · MIT · offline · no permissions or default shortcuts.

```sh
mardo plugin install mardo.petri-net-concurrency
```

For a local checkout, run `mardo plugin install ./petri-net-concurrency` from the repository root. Place the caret inside a `petri` or `pnet` fence. Open **View → Command Palette** and search for **Petri Net**.

| Command | What you get |
| --- | --- |
| Audit and draw | Current marking, enabled transitions, bounds, deadlocks, liveness, matrices and exact P/T bases |
| Fire a transition | Native picker showing each enabled transition and its next marking |
| Reset simulation | Return to the initial marking without editing the note |
| Show reachability graph | Red deadlocks, marking and firing lists, and the Karp–Miller tree for ordinary nets |

Open **SVG 1.1 source** to select and copy a diagram. Escape closes a report. Simulation follows the most recently used block and resets when the source document changes. Every audit starts its graph at M0.

## A weighted exchange

```petri
P raw=4 done=0
T process recycle
raw -> process : 2
process -> done : 3
done -> recycle : 3
recycle -> raw : 2
```

![Two places exchanging weighted batches with the process transition enabled](examples/process.svg)

**Process** consumes two raw tokens and produces three done tokens. The invariant is `3 × raw + 2 × done = 12`. Append `fire: process process recycle` to start the simulation at `(2, 3)`. A disabled step reports its position.

- Declare places with `P` and transitions with `T`. Names are distinct, case-sensitive ASCII identifiers. Use spaces or commas. Omitted counts start at zero. You can also set `M0: raw=4`.
- Write one arc per line. Positive integer weights default to one. Parallel weights add. Use `#` for a comment.
- `done -| process : 3` inhibits the transition whenever `done ≥ 3`. Inhibitors consume nothing. Multiple thresholds on the same pair take the minimum.

## Find a deadlock

```pnet
P ready=1 queued done cancelled
T submit finish cancel
ready -> submit
submit -> queued
queued -> finish
finish -> done
queued -> cancel
cancel -> cancelled
```

[This reachability graph](examples/deadlocks.svg) has two terminal markings. The shortest traces are `submit → finish` and `submit → cancel`. A terminal marking with no enabled transition is a deadlock even if the process ended as designed.

## Read the evidence

- Matrices use place rows and transition columns. A firing adds the corresponding column of `C = O − I`. Markings, arc weights and rational RREF use BigInt. Primitive integer vectors span the rational kernels. Signs may be mixed. A T-invariant alone does not establish a feasible firing order.
- Every P-invariant is checked on every explored concrete marking. Breadth-first discovery yields shortest witnesses. A transition is dead if never enabled, and live if every terminal SCC has a state enabling it. One SCC means the net is reversible. Even in a partial graph, a deadlock rules out liveness for every transition. A deadlock distinct from M0 also rules out reversibility.
- For an ordinary net, `P x`, `T up`, `up -> x` on separate lines yield **ω**. The report gives a prefix and repeatable growth cycle. Inhibitor arcs invalidate monotone acceleration, so their analysis uses concrete exploration only. A partial graph retains witnessed failures and marks unproved properties **unknown**.
- Editor guards allow 4,096 UTF-16 units per block, 16 places, 16 transitions, 256 markings, 2,048 edges and 512 coverability nodes. Time budgets can stop exploration earlier. Graphs above 24 markings or 60 edges use the transition list. Long labels may be abbreviated in drawings. Tables retain the values.

## Verify locally

`lib/net.js` exports `parseNet`, `enabled`, `fire` and `replay`. `lib/explore.js` exports `audit(net, {stateLimit, edgeLimit, treeLimit})`.

Run `npm test` for Node or `bash test/verify.sh` on macOS for both engines, both working directories, byte comparisons, XML checks and timings. No dependency installation is needed. The 720 seeded cases cover conservative random nets, buffers, semaphores, dining philosophers and unbounded counters. Benchmarks run 300 complete analysis workloads and 50 diagrams.
