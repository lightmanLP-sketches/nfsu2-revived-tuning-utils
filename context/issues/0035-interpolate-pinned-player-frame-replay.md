# ISSUE-0035 — Interpolate player-pinned frame movement during analyzer replay

- **Kind:** task
- **Source:** developer
- **Status:** open
- **Area:** analyzer / replay / player-pinned frame / interpolation

## Complaint

Developer:

> добавь еще задачу. на анализе в реплеях. interpolate player-pinned frame movement, so they wouldnt insta jump making it hard to read

## Context

When replaying a recording in the analyzer with the frame pinned to the player, camera/frame movement jumps instantly from one sampled position to the next instead of moving smoothly. The jumps make the replay hard to read; player-pinned frame movement should be interpolated between frames.

## Clarification (2026-12-31)

Developer clarified that "frame" here is not the replay camera frame but the red-bordered **info frame/plate** (time, speed, TOPM box) pinned to the player marker on the track/replay. The task is to interpolate movement of this player-pinned info frame/plate between recorded frames so it does not jump instantly and stays readable.
