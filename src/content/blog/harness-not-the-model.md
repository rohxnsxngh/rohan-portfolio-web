---
title: "The Harness Was the Problem"
date: "2026-12"
author: "Rohan Singh"
image: "/images/blog/harness-not-the-model/probe-by-area.png"
status: "Complete"
description: "We replaced a frontier model with a small open one and our data assistant got better. On the same 35 questions it went from 47% to 94%, and the gain came from the code around the model: the tools, the loop and a check that removes figures no tool returned."
tags: ["agentic AI", "LLMs", "evals", "OctaPulse", "open models"]
---

In September we rebuilt the data assistant inside the OctaPulse platform. It is the chat box where a team at a trout farm or a processing plant asks "how many fish in this folder are deformed" and gets an answer from their own data.

The easy version of this story is that we upgraded the model. We did close to the opposite. The old assistant ran Claude Sonnet 4. The new one runs Qwen3.6-35B-A3B, an open mixture-of-experts model with about 3 billion parameters active per token, through OpenRouter.

On a 35-question capability probe, that small model scored 47% in the first version of the new system. In the last full run before it shipped, it passed 33 of 35 on the same probe, or 94%, and 97 of 100 on a separate question set it had not been tuned against. The model did not change between those numbers. Everything around it did.

## What the old assistant was actually doing

It had ten fixed tools over five tables. Before the model saw each question, it pulled the latest 50 phenotype assessments and up to 500 environmental readings from the last 14 days, summarized them, and put the summary into the system prompt under a line that said "Total assessments analyzed". That was a sample of the newest rows, presented to the model as if it were the whole dataset.

When it called a tool, the data went to the chart in the UI. The model got back a one-line summary, something like "Retrieved 42 data points for temperature," and never saw the 42 points. So it could draw a correct chart and then describe it wrong. And it got one tool round, so a wrong first lookup had no second try.

We never ran the old assistant through the probe below, so I cannot give it a score. Reading the code was enough. **A stronger model cannot read rows it was never sent.**

## An agent is a loop, and most of the loop is yours

When I [teach agentic AI](/blog/teaching-agentic-ai), I describe an agent as a loop around a model. The model only ever produces text from a transcript. Everything else, from spotting a tool call to running it and feeding the result back, is ordinary code.

So when an agent is bad, look at the harness first. It decides:

- which data exists in the model's world at all
- which tools it can see on this turn
- what it gets back from a tool, and how much of it
- how many times it may go around
- what happens to its answer before a person reads it

The old assistant got most of those wrong.

## The first rebuild scored 47%

The probe asks whether the assistant can go into detail, draw graphs, compare two groups of fish, answer production questions and understand the plant floor plan: 35 questions, seven per area, each with a true answer computed from the database.

The first version of the new system already had the open model, typed tools and five rounds. It scored 47%, graded by an LLM as pass, partial or fail: 86% on graphs, 21% on the floor plan.

The failures were more useful than the score:

- **It invented a whole table when a lookup failed.** One folder name did not resolve, the comparison tool returned early, and the model wrote a two-folder comparison anyway with every number made up. This was the most dangerous thing the probe found.
- **It invented the slowest day.** The production tool sent the model totals but not the daily series. The model named a day that had actually produced thousands of fillets, and on a rerun it named a different wrong day.
- **It flipped its verdict on the same data.** Asked whether one group was more deformed than another, it said no on one run and yes on the next. The real difference was a few points and not statistically significant. Without a test, "is it real" was a coin toss.
- **It ignored its own result.** It said a set of folders had no phenotype data immediately after its own tool returned hundreds of scored images from them.

The probe also tagged a root cause on every non-pass. Of the 27 questions that did not fully pass, 9 were a missing tool, 6 were a tool missing a parameter, 4 were tool bugs, and 2 were prompt or chart issues. Only 6 were the model reasoning badly.

One of the passes, a detailed summary, got every figure right. The probe's note on it is the rest of this post in one line: when the tools return the data, the model reports it faithfully.

## What we changed

**Typed tools that read everything the user may read.** The rebuild launched with 36 tools, from plant throughput and fish scores to pedigree, water quality and the floor plan, and it has grown since. Every tool reads through a per-turn scope of the company's own data plus what has been shared with it, and resolves names inside that scope. Several matches come back as a clarifying question, none as a list of valid names.

Generalized, a tool looks like this:

```python
@tool(domain="phenotype")
def compare_groups(scope, groups: list[Group], traits: list[str] | None = None) -> ToolResult:
    pooled = [load_scores(scope, resolve(scope, g)) for g in groups]
    tests = [fisher_exact(a, b), mann_whitney(a, b), newcombe_ci(a, b)]
    return ToolResult(
        for_model={"groups": summarize(pooled), "tests": tests},  # what the model reads
        visualization=grouped_bars(pooled),                       # what the user sees
        caveats=unscored_members(pooled),
    )
```

The important part is the split. The model gets the actual numbers as compact JSON, capped at about 12,000 characters. The user gets the chart. Both come from the same rows.

**Statistics belong in the tool.** The flip-flopping verdict went away when the comparison tool started running the tests itself: Fisher exact and Mann-Whitney on the difference, a Wilson interval on each rate and a Newcombe interval on the difference between them. The prompt says to call a difference real only when the tool's verdict does.

**A router, so the model sees a short menu.** One small forced function call picks the data domains a question touches, and the model sees only those tools plus a few catalog tools. It is a relevance filter, not access control. If routing fails, the model gets every tool, because a wrong filter costs an answer and extra tools only cost tokens.

**A loop with room to recover.** Up to seven tool rounds, with repeated identical calls served from a cache for free, then one forced answer round with tools off so the model answers with what it has. The answer round gets its own 4,000-token cap.

**A grounding check before anyone reads the answer.** This is the piece I would build first next time. Every number in the draft has to be reachable from this turn's evidence: the tool payloads, the question and the conversation. If the check fails, the model gets one corrective round. If figures are still unsupported after that, the check removes the table rows and sentences that carry them, and the answer says some figures could not be verified.

```python
draft = await model.answer(messages)
verdict = grounding.check(draft, evidence)          # evidence = every tool payload this turn
if not verdict.ok:
    messages += [draft, f"These figures are not in any tool result: {verdict.missing}. "
                        "Look them up or remove them."]
    draft = await model.answer(messages)
    verdict = grounding.check(draft, evidence)
    if not verdict.ok:
        draft = grounding.strip(draft, verdict)     # drop the rows and sentences, then say so
```

The answer is not streamed, because the check runs first. That is the right trade for numbers people make decisions on.

The default model is still the small one. If the provider is down, requests fall back to a larger open Qwen model, and there is a setting to send hard questions to a stronger model, which is off.

## The grounding check is code, and code is wrong in both directions

In September, the first version that checked table rows deleted correct figures in 8 of 153 answers. We fixed that. Then the final probe found the opposite hole: an invented hourly table passed, because the check accepted any sum or difference of two evidence numbers, and in a dense series some pair reaches almost any integer. When a review planted fabrications into correct answers, the check caught 2 of 21. Derived numbers now combine only figures the answer itself states.

The same month, one round of fixes introduced a false positive on tables with one column per period. It stripped the correct best and worst days from a production answer in 2 of 4 samples, and cost the probe a question. The fix was to check each cell against its own column's record.

Two stricter checks are built and neither is on in production. In production the check still skips years and integers up to 5 as noise, so "1950 fish" and "3 fish" go unchecked. A strict mode that checks them, and requires date context around a year, is merged but switched off until our benchmark measures it. A second check binds each number to the statistic it sits next to. On 2,000 invented sentences it accepted 3%, down from 33%, and rejected none of 52 honest ones. It waits on a live benchmark run, because, as September showed, a stricter check can also delete correct numbers.

## How we measured, and what the numbers mean

The **probe** is the 35 questions above plus 18 follow-ups, the same before and after. The **main set** is 100 questions and is the out-of-sample check. About half are based on questions real users had asked, typos kept, and the rest add tenancy probes, 16 traps (data that looks present and is not, two folders with the same name), non-English questions and follow-ups.

The correct answers come from code that never imports the assistant, so the grader cannot inherit its bugs. A question passes when the answer matches the truth within tolerance, the expected chart or images are there, and nothing from another company appears in the answer or any tool trace. An LLM judge scores every answer too, reported beside the pass rate.

| | Before | After (end of September) |
|---|---|---|
| Probe, 35 primary questions | 47% (LLM-graded, partial credit) | 33/35 (94%) |
| Main set, 100 questions | not run | 97/100; judge-correct 93% |
| Real tenancy leaks | none seen | 0 in every run |

![Bar chart of probe scores by area for the first harness and the rebuilt one: graphs 86% to 100%, detail 50% to 86%, production 50% to 100%, compare groups 29% to 100%, floor plan 21% to 86%, overall 47% to 94%](@images/blog/harness-not-the-model/probe-by-area.png)

*The probe by area. The before column was graded by an LLM with partial credit, the after column by deterministic checks against truth values we recomputed from the database, so read the trend rather than the exact gap.*

There are limits to what this shows. Each figure is a single run, and runs vary: a second routing setup scored 99 of 100, and most of that gap is run-to-run variance. A few small fixes went in before shipping that were never re-run on the full sets. And the fixes were aimed at the probe's failures, so the probe flatters them. That is why the main set matters more, and why we have since built a further benchmark, including planted-truth cases, that has not yet been run live.

## What still fails

One multi-part question has failed on the small model in every run. It spends its rounds on the wrong tools, then writes nothing twice, so the loop falls back to a templated answer built from what succeeded.

The grader passed 97 and the judge called 93 correct, so I read the passes the judge rejected. Three are judge strictness or a judge artefact. One asked which parameter the user meant instead of answering. One re-queried the wrong scope and reported a wrong number the grader still passed, and that is the one that worries me.

An earlier run gave a species the wrong common name from memory, because the tool returned only the Latin name; adding common names fixed it. When the model fills a gap from memory, give it the fact instead.

The evals also missed something no question could catch. The first deploy briefly disrupted another part of the platform for a few minutes, because the chat page's burst of database calls shared a connection with it. The evals had run the assistant alone.

Later, a benchmark comparison looked like a 22-point win for new settings. It was 30 provider errors in one run against 2 in the other. We count errors before comparing runs now.

## Read what the model was shown

The model was the cheapest part of this system to change, and it was the least likely to be the problem. Every large improvement came from giving the model data it had never been sent, a tool it did not have, another round to recover in, or a check that removes numbers it should not have written.

**Before you blame the model, read exactly what it was shown.** Most of the time the bug is there.
