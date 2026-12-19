---
title: "Counting Each Fish Exactly Once"
date: "2026-12"
author: "Rohan Singh"
image: "/images/blog/counting-each-fish-once/hand-off-trace.png"
status: "Complete"
description: "Counting each trout an operator lays on a bench exactly once, from an edge camera, took four measured findings. Each one ruled out the design I would have drawn first."
tags: ["computer vision", "OctaPulse", "aquaculture", "edge AI", "state machines"]
---

Detecting a fish on a board is a solved problem. Our segmentation model finds a trout lying under an overhead camera with confidence in the 0.9s. Counting that fish once, and only once, as an operator lays it down, lets go, picks it up and reaches for the next one, is not.

The counter I shipped gets 47 out of 47 on the clip it was built against. Getting there meant throwing away every design I would have drawn on day one, each because of a number rather than an opinion.

## The Job Is to Replace a Foot Pedal

On a phenotyping bench, an operator lays a fish flat on a board under a Luxonis OAK 4 camera, takes their hand away, and later lifts it off and lays down the next one. Until now someone pressed a foot pedal for each fish. The goal was to count each placement automatically and save one good frame of it for measurement. The camera runs a small trout-and-hand segmentation model rather than a box detector. That choice matters later.

Everything below was measured on one reference clip of that rig, about three and a half minutes at 30 fps, with 47 placements I established frame by frame by eye. Its detections are replayed through the shipped code as the acceptance test. If a change moves the count off 47, it fails.

## One Fish Is Not One Detection

The first obvious design is to count detections: one trout instance, one fish.

On the clip, a single fish splits into two to six separate trout instances in 1,064 frames while a hand is in shot, and in 2 frames while it is not. A hand across a fish cuts its mask into pieces, and each piece is reported as a trout.

So instance count is never a signal. Object area is the maximum over instances, never the sum, because summing overlapping duplicates reaches 2.1 times a whole fish. And every capture decision waits until the hand has been clear for a few frames, when a single instance is the norm.

Fragmentation was an occlusion artifact. The fix was to stop making decisions during occlusion.

## The Board Is Not Always Empty Between Fish

The second obvious design is a latch: count when a fish appears, re-arm when the detection disappears.

At frames 1,155 to 1,174 the operator lifts one fish out of the top of the frame while lowering the next one in. No frame in that exchange has zero trout detections, at any confidence. A latch waiting for an empty board merges the two placements and loses a fish.

![Line chart of the largest trout mask per frame from frame 1,115 to 1,235. The mask sits near 0.08 of the frame while a fish rests, drops to between 0.014 and 0.036 for the 20 frames of the hand-off, then climbs back to about 0.08 for the next fish. At least one trout is detected in every frame.](@images/blog/counting-each-fish-once/hand-off-trace.png)

What does change is size. For those 20 frames the largest mask shrinks to between 0.014 and 0.036 of the frame, because a carried fish is small in the image and a fish lying flat is not. So occupancy is a size latch with hysteresis on the largest trout mask, as a fraction of the visible board. The area signal goes through a short median first, then a short debounce turns the board occupied and a longer one turns it clear. Without that median, 25% mask-area noise lost a mean of 8 fish per run. With it, none.

This is why the model had to segment. A fish in a hand and a fish on the board have nearly the same bounding box and very different masks.

## Frame Differencing Cannot Tell You a Fish Is Still

Once a fish is on the board, I want the frame where it has come to rest. The obvious stillness test is to difference consecutive frames. On this footage that signal swings between 0.3 and 8.0 on alternating frames while the fish sits perfectly still. The cause is the video codec's group-of-pictures structure: 407 of 408 frames at that phase exceeded any usable threshold on a board that was either empty or dead still.

It took me three attempts to rescue it, ending with differencing against the frame two back, which finally cancels the gain component that mean subtraction leaves behind. Then I threw it away anyway, because detection geometry separates the same two states just as well: a median-of-3 smoothed box centroid that has to hold within a small fraction of the fish's own box diagonal. The smoothing absorbs single-frame box-edge flaps of up to 45 pixels on a motionless fish. It needs no pixel access, ignores lighting, and costs microseconds. When a signal needs three fixes to work, check whether one you already have answers the same question.

## The Size Latch Alone Still Double-Counts

The latch passed the clean clip and failed the noise sweep. Under heavy mask noise the area dithers across its own threshold, the latch re-arms, and a fish lying still gets counted twice.

So a second count now requires positive evidence that the previous fish left, and the two kinds of witness are not equal.

Transit is proof. A trout instance clipped against the board boundary while no longer a whole fish is on its way out, because a fish cannot leave any other way. All 47 transitions on the clip do this. No resting frame ever does, including one fish that rests 23 pixels from the left edge.

Empty is only the absence of evidence. A burst of dropped detections looks identical, and 22 lost frames were enough to re-arm the latch on a fish that had never moved. So when empty is the only witness, the next fish must also sit some distance from where the last one was counted, or the count is suppressed and an alarm is raised. That distance is a little over half the closest spacing on the clip, where two consecutive placements landed 0.027 of the board apart. It is the thinnest margin in the design. Mask area is left out of the test, because two different fish can have nearly identical areas.

## A Recount Is Structurally Impossible

The counter is a small state machine fed one frame of detections at a time. It starts armed, and moves to occupied when the smoothed largest trout mask stays above threshold long enough. It counts once the hand has been clear for a short debounce, exactly one confident trout of the right size sits inside the board, a departure witness exists for the previous fish, and the smoothed centroid has held still. If the hand returns, the board clears, or about four seconds pass without the fish settling, and nothing has been counted yet, it counts anyway and tags the event degraded. Once it has counted it is latched, and counting again needs both a fresh occupancy and a departure witness for this fish.

What I care most about is how the latch clears. The counted flag is set when a count is emitted and cleared in exactly one place: the rising edge of occupancy. Not when the hand leaves, not when it returns, not on a timer. A hand that withdraws, comes back and withdraws again inside one occupancy cannot produce a second count. **A recount is structurally impossible rather than merely unlikely.**

## Every Threshold Is a Ratio and Every Wait Is a Duration

Thresholds are fractions of the board, the frame or the fish's own box, never pixels. Every dwell is a duration, stored as a frame count at 30 fps and rescaled to the real frame rate. With absolute constants, the first version lost 6 fish to a 15% box-scale bias, and 4 at 15 fps and 11 at 10 fps, because a debounce counted in frames gets shorter in real time as the frame rate drops.

The occupancy threshold is also learned from the first seconds of footage, which widened tolerance to camera height, lens and fish size from 0.85 to 1.1 times nominal to 0.5 to 2.5 times.

## Never Miss, but Say So

A live fish sometimes never holds still. One plateau on the clip is 9 frames with the fish moving 3 to 5 pixels per frame throughout. Rather than lose the count, the counter emits the best frame it saw and tags it degraded, which downstream morphometrics must honor. 46 of 47 captures on the clip are clean.

## Count Now, Improve the Picture Later

The count commits a median of 0.27 seconds after the hand clears, worst case 1.0 second. The saved image is separate: while the same fish rests, a sharper frame that passes every gate replaces the one held. That lifted the saved frame from 87% to 98% of the best sharpness available in its window.

Replaying the clip found a bug in that upgrade. Four of 47 clean captures had been upgraded to the last frame before the hand came back, with a hand already entering the edge of a photo tagged measurement-grade. The count was never wrong. The picture was.

The guard asks whether there is a hand within a couple of frames on either side, and the forward half cannot be answered on the frame itself. The first cut held a single candidate and applied it at once. Candidates now wait in a short queue until their whole guard window is in the past and hand-free. That costs a few frames of memory, never a video buffer. After the fix, clean captures beside a hand went from 4 to 0 and upgrades from 33 to 41, with the count still 47.

## I Trust It Because I Tried to Break It

One clip is one sample. Most of my confidence comes from breaking the inputs on purpose and replaying:

| test | result |
|---|---|
| reference clip, 47 placements | 47 exactly once, 0 missed, 0 double, 0 spurious |
| every 1- or 2-frame detector blackout, at every position | 0 double, 0 missed |
| every 3-frame blackout, at every position | 0 double, 12 missed (0.2%) |
| 1,681 Monte Carlo noise trials | 0 double and 0 spurious in every trial |
| confidence noise σ 0.15, 6% detection dropout, ±10 px box jitter | 120 of 120 perfect runs each |
| systematic confidence bias from -0.20 to +0.30 | 47/47 throughout |
| 184 restarts mid-fish | 0 recounts |
| 30 / 15 / 10 / 7.5 fps | 47 / 47 / 46 / 46 |
| hand detector 2, 4 or 8 frames late | 47/47 each |
| a hand or trout false positive that never goes away | recovers and raises an alarm (was 0 of 47, silently) |

The bias row is there because a quantized model is biased, not merely noisy. With the capture confidence floor at 0.90, a uniform shift of -0.10 put every fish below the bar and returned 0 of 47. The floor now sits well below the lowest confidence seen on a resting fish, which was 0.94.

The last row is the one I like most. An early version, faced with a detection that never went away, counted nothing for the rest of the clip and said nothing. Now it recovers and tells the operator why.

**The only failure mode left under noise is an undercount.** That is the recoverable direction. A missed fish is still on the bench and still in the video. A double count is a phantom row nobody can find later.

Replay cannot catch everything. The first deploy to real hardware found that the letterbox padding the counter measures the board from was not 0, as the code assumed, but exactly 16 on every pixel, which is limited-range video black. No bar was ever found. Bars are now detected as flat, dark and symmetric.

## What It Does Not Survive

A box-scale bias beyond about 15% is a calibration fault that needs the board re-measured. Two fish on the board at once is refused with an alarm rather than guessed, so it undercounts loudly. A detector blackout longer than the clear debounce while the fish is moved looks exactly like a removal. A fish gripped until its mask collapses and set back down just past the re-identification distance counts twice, which is the thin margin from earlier. And every claim about false positives assumes the deployed model's confidence floor for keeping detections stays at or below 0.10.

All 12 alarm types reach the operator. On the reference clip, none fire.

## None of This Is Specific to Fish

Count physical events from a detector and you hit the same four walls. The detector's unit is not your event unit, so decide only when the occluder is gone. Absence of detection is not absence of object, so latch on something that changes, like size. Pixel signals carry the codec and the lights with them, so prefer geometry you already have. And re-arming needs evidence, not silence. Under all four, make the recount impossible by construction, and when you must be wrong, be wrong in the direction you can recover from and say so.

Detecting the fish took a model. Counting it took a state machine that only clears its own memory in one place.
