# Evaluating the local workflow

Use Python 3.10+ and a dedicated DevForge instance with the gVisor worker prepared. The collector checks `/api/v1/me` for local identity and offline model mode before each trial. It connects only to loopback on port 8080 by default. Keep that instance in local mode throughout the experiment.

From the repository root, start with one trial per app.

```sh
python3 evaluation/benchmark.py collect /tmp/smoke.jsonl --repetitions 1
python3 evaluation/benchmark.py report /tmp/smoke.jsonl
python3 -m unittest discover -s evaluation -v
```

Collection creates a fresh project per trial, automatically approves its two revisions, builds the app and fetches its staging preview. It leaves projects, images, containers and reports available for inspection. Allow enough Docker storage and memory. Questions, pauses and budget stops end a trial without a reply or resume. The default polling deadline is 600 seconds. Timed-out runs receive a cancellation request, which the server may decline during deployment.

For the planned sample, omit `--repetitions` to run ten rounds of task board, expense tracker and inventory. Set `--cap-cents`, `--port` and `--timeout` as needed. Each result is flushed to a new JSON Lines file. Transport errors stop collection and preserve prior rows. Check the sample counts before drawing conclusions.

## Interpreting a report

- Build success comes from the runner's build check. Healthy staging also requires a delivered status, passing evidence, commit, digest and an accessible preview with the bundled app.
- The repair denominator includes trials with a retry or a failing verification report. A passing report after one to three retries counts as repaired. A zero denominator gives a null percentage.
- Local costs are simulated ledger cents. Elapsed time covers run creation through the final observation. Interventions count answers and decisions outside the harness. Automatic approvals are recorded separately.
- PRD targets are 90% build success, 90% healthy staging and 70% repairs. A smoke run cannot establish those rates.

## Comparing approaches

```sh
python3 evaluation/benchmark.py report /tmp/six.jsonl --baseline /tmp/single.jsonl
```

The collector exercises the six-role template workflow. Supply independently measured single-agent trials in the same row format with a distinct `approach`. The report rejects repeated run IDs and differences in briefs, app counts, model, tools, spending cap, deadline or independent suite. The baseline implementation and independent hidden tests are outside this harness.

To include hidden-test results, add an `independentSuite` version to every row of both datasets. Add a boolean `independentPass` only for the matching commit that was actually tested. Its denominator reports tested commits, with null percentage when none were tested. Compare that coverage alongside quality, interventions, cost and elapsed time before choosing an approach.
