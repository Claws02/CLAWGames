# claw-tools

Canonical copies of the CLAW checker scripts. Pure Python 3.8+, no dependencies.

| Script | Version | What | Skill that bundles a copy |
|---|---|---|---|
| `game_audit.py` | `--version` | Static baseline audit of a web game (profiles: full, minigame, embedded) | claw-game-baseline |
| `claw_color.py` | `__version__` | Contrast, colourblind distinctness, OKLCH scales, DTCG tokens | claw-color-system |

Change a script here first, bump its `__version__`, then update the skill's copy.
Called by `.claude/hooks/stop-check.sh` and the `runner` agent.
