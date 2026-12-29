# ISSUE-0025 — Study integration with BigQ Time Attack, Drift Recorder and Event Validator

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** drift / external tools / verification / recordings / analysis

## Complaint

> изучить возможную интеграцию с (bigq time attack, drift recorder, event validator) https://discord.com/channels/1561868371568623707/1583916416870916188 и https://discord.com/channels/1561868371568623707/1587136123778633920 относительно дрифт треков, записей, верификации, анализа.

## Context

The developer pointed to two Discord channels in the project's server:

- <https://discord.com/channels/1561868371568623707/1583916416870916188>
- <https://discord.com/channels/1561868371568623707/1587136123778633920>

The named tools are **BigQ Time Attack**, **Drift Recorder** and **Event Validator**. Discord content is not accessible from the repository/agent environment, so the integration details must be researched from those channels or directly with their authors. No API, file format, track list or verification rules for these tools are documented in-repo yet.

Drift-related groundwork and gaps live in ISSUE-0022 (drift sessions/laps and recorded fields), ISSUE-0023 (analyzer drift statistics) and ISSUE-0024 (drift deltas). Blackbox currently records drift only partly (`race.driftScore`, slip channels) in `context/formats/v1-blackbox.md`.

## Desired outcome

Investigate and document whether and how NFSU2 tuning tools can integrate with BigQ Time Attack, Drift Recorder and Event Validator for drift tracks, submitted/live records, run verification and analysis. Clarify each tool's purpose, inputs/outputs, formats or APIs, track/route definitions, anti-cheat/verification approach, hosting/auth requirements and licence constraints. Identify concrete integration candidates (sharing drift track maps/zones, exporting recordings/results, verifying runs, importing event leaderboards, common drift score/metric definitions) and risks. Record findings and a recommended scope; do not build an integration before the research and an explicit decision.
