---
title: "OctaPulse: Computer Vision and Robotics for Seafood Production"
date: "2025-12"
status: "in-progress"
image: "/images/experience/octapulse/81297189-8C22-4939-AA1B-520078DC9FA3_1_105_c.jpeg"
description: "The company I co-founded (YC W26): cameras and edge vision that measure every fish, a digital twin of the farm and the processing plant built from those measurements, and the robots that act on it."
tags: ["computer vision", "robotics", "digital twin", "edge AI", "aquaculture", "YC W26"]
featured: true
---

OctaPulse is the company Paul Grech and I founded at Carnegie Mellon in 2025. We went through Y Combinator's Winter 2026 batch as a team of two, working out of Pittsburgh. The one line: we are building the data and robotics layer for seafood production, from the hatchery to the processing line.

This page is the short technical tour. The longer story of the company is on my [OctaPulse experience page](/experience/octapulse-cto/).

![Rohan Singh and co-founder Paul Grech standing in front of long parallel concrete raceways at a trout farm, arid basalt hillside behind them](@images/experience/octapulse/81297189-8C22-4939-AA1B-520078DC9FA3_1_105_c.jpeg)

## The problem

Aquaculture now produces more of the world's aquatic animals than wild capture does, and wild capture has been flat for decades. Any growth in seafood supply has to come from farming.

Most farms still cannot reliably count, weigh or evaluate their own animals. Feed is the largest cost on a farm, and it is dosed against an estimate. Grading, the decision about which fish will not thrive, is made by eye, at speed. At the broodstock and hatchery stage, measuring a fish for breeding still means netting it, anesthetizing it and measuring it by hand, about five minutes per fish.

The animals are alive, underwater and look alike, so the measurement layer that other industries take for granted does not exist yet. That is the gap OctaPulse works on.

## The system

There are four parts, and they share one workspace and the same per-fish measurements.

### 1. Cameras and edge vision

Capture units run the vision models on the device instead of streaming video to a server, because a plant's network is not something a measurement should depend on. They are passively cooled in sealed enclosures with no moving parts, since a fan is an intake for water.

The fleet is built to fail loudly. A watchdog checks whether each unit is actually reachable on the private network, not just whether its process is running, and power-cycles it if it is not. Telemetry queues on the device and flushes in batches, and every event carries a unique sortable ID so a replay after a crash deduplicates instead of double-counting.

### 2. Phenotyping

A fish photographed during normal handling is measured for shape, size and condition and linked to its family, so breeding teams can compare families side by side.

The measurement starts with a calibrated mat and a printed scale reference, so every image carries its own scale. Instance segmentation isolates the body and eight features (eye, gill cover and six fins), and a geometry step converts pixels to real units. One photograph, under 30 seconds, gives one row per fish with 20-plus traits. A failed measurement is flagged, never estimated.

<video autoplay muted loop playsinline preload="none" poster="/videos/octapulse/phenotyping-measured-trout_poster.jpg" width="100%" style="margin: 20px 0; border-radius: 8px; aspect-ratio: 16 / 9;"><source src="/videos/octapulse/phenotyping-measured-trout.mp4" type="video/mp4"></video>

*Segmentation masks for body, fins, gill cover and eye resolve into an outline, a midline and a length, depth and weight readout.*

### 3. The digital twin

A digital twin is a live model of a physical site, accurate enough that you can ask it questions instead of asking the water. On a processing line, we install cameras and place each one on the site's own floor plan. Every fillet is found and outlined as it passes, so counts, throughput and colour come from the product rather than a clipboard. The dashboard shows the whole plant on one screen, and a built-in assistant answers questions from the plant's own records and says so when the records do not hold the answer.

On a farm, the twin is built from the individual animal up: each fish becomes a row, rows become a population, and populations become a history. With that in place, feed becomes a control problem, grading runs on evidence, and breeding programs can characterise far more animals.

### 4. Robotics

The robotics layer is where the twin starts acting on the world. We are developing robot cells that pick whole fish and fillets off the belt and place them in crates, one cell per station. It is in development: designed, simulated and running as a prototype, with pilots on partner lines next.

A fillet is deformable, slippery and never the same shape twice, so there is no fixed pose to script. We use imitation learning: demonstrate the motion and let the policy learn the distribution. The hard part is the gripper, because pinching damages product. Simulation carries the layout and debugging work, and real demonstrations carry the deformable contact that simulation runs too slowly to cover.

<video autoplay muted loop playsinline preload="none" poster="/videos/octapulse/robot-cells-line_poster.jpg" width="100%" style="margin: 20px 0; border-radius: 8px; aspect-ratio: 16 / 9;"><source src="/videos/octapulse/robot-cells-line.mp4" type="video/mp4"></video>

*Simulation render of robot cells along a processing line, picking whole trout off the belt and placing them into crates.*

## My role

I am one of two co-founders, so the job is whatever the company needs that week: writing vision models, specifying enclosures, debugging a camera that dropped off the network in a plant I am not standing in, working on gripper compliance, reading genetics literature, talking to farmers, hiring and fundraising. The common thread is holding the whole system in my head: biology, hardware, software and operations.

![Rohan and Paul beside a Y Combinator check-in screen showing 'OctaPulse (W26)'](@images/experience/octapulse/42DEAF7C-EA45-4DB2-AD07-AFBB0227D2AB.JPG)

## Further reading

- [Running a Fish Farming Company Through YC W26](/blog/running-octapulse-yc-w26/): what the batch felt like when your timelines belong to biology.
- [Reading a Fish Farm Like an Architecture Diagram](/blog/full-stack-autonomous-fish-farm/): the farm, layer by layer, and which layers can be automated now.
- [What Autonomy Actually Means on a Fish Farm](/blog/what-autonomy-means-fish-farm/): autonomy as a measure, decide, act loop, and why farms are stuck on the first step.
- [Computer Vision Challenges Unique to Marine Environments](/blog/marine-computer-vision/): scattering, specular highlights and a deformable subject.
- [Getting Into Y Combinator: The OctaPulse Journey](/blog/yc-experience/): what the application and interview actually select for.
- [Lessons From Going Through YC as a Robotics Company](/blog/yc-robotics-lessons/): a weekly cadence for a business with lead times.
