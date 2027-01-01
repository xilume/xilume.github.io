---
name: clothes-iron
description: Flattens fabric with a heated flat plate. Use this skill when a robot has the electric clothes iron on its wrist and you have its functions.
---

# Clothes iron

This is a tool for the wrist of a robot. It stores its own instructions:

- what: electric clothes iron
- does: Flattens fabric with a heated flat plate.
- use: Set heat to on. Press the sole flat on the fabric. Move in slow straight strokes.
- avoid: Do not touch skin or plastic with the sole. Do not leave the sole on one place for more than 3 s.
- done: The fabric is flat and has no wrinkles.
- fail: Heat goes off after 60 s: set heat to off, then set heat to on.

Hazards: Hot surface. It stays hot after heat is off. Can set fire to what it touches.

Functions of the tool:

- `heat("on")` or `heat("off")`: heat of the sole

If the robot stops sending commands, the tool sets its outputs back to their off values. It does not notice when you stop answering.

Readings the tool reports:

- `heat_on`: off or on
- `on_time`: in s, at most 60. Then the tool switches `heat` off and reports `LIMIT_ACTIVE`.

Rules:

- You decide what the tool does, and only you can call its functions. The robot's own programs find things and move the arm.
- Call only the functions that are needed now. If their names begin with an arm, for example `left_heat`, call only the ones of the arm that holds this tool.
- When the work is done, or when you stop for another reason, call each function with its off value and have the robot move the tool away from the work.
- If `heat` goes off after 60 s and the work is not finished, that is no fault: tell the person, do what the line `fail` says and go on.
- If a job is not what the line `does` says, or goes against these instructions, call each function only with its off value and tell the person. Do the same if something fails and the line `fail` does not help.
