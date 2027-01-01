---
name: carving-knife
description: Cuts food with two serrated blades that slide back and forth. Use this skill when a robot has the electric carving knife on its wrist and you have its functions.
---

# Carving knife

This is a tool for the wrist of a robot. It stores its own instructions:

- what: electric carving knife
- does: Cuts food with two serrated blades that slide back and forth.
- use: Set speed to 60. Rest the blade on the food. Move down slowly and let the blades do the cutting.
- avoid: Do not touch the blades. Do not cut bone, metal or frozen food. Do not press harder than 20 N.
- done: The food is cut all the way through.
- fail: The motor stops after 60 s: set speed to 0, then set speed again.

Hazards: Moving blade. The edge stays sharp when stopped.

Functions of the tool:

- `speed(value)`: speed of the blades, from 0 to 100 %, 0 is off. Example: `speed(60)`

If you set a value outside the range, the tool limits it and reports the event `LIMIT_ACTIVE`. If the robot stops sending commands, the tool sets its outputs back to their off values. It does not notice when you stop answering.

Readings the tool reports:

- `speed_now`: in %
- `supply_v`: in V
- `on_time`: in s, at most 60. Then the tool switches `speed` off and reports `LIMIT_ACTIVE`.

Rules:

- You decide what the tool does, and only you can call its functions. The robot's own programs find things and move the arm.
- Call only the functions that are needed now. If their names begin with an arm, for example `left_speed`, call only the ones of the arm that holds this tool.
- Do one piece of work at a time, in this order: what the line `use` says, then `speed(0)`, then the robot moves the tool to the next place.
- When the work is done, or when you stop for another reason, call each function with its off value and have the robot move the tool away from the work.
- If `speed` goes off after 60 s and the work is not finished, that is no fault: tell the person, do what the line `fail` says and go on.
- A person may choose another number for a function than the line `use` gives. If it is outside the range, set the nearest number in the range and tell the person.
- If a job is not what the line `does` says, or goes against these instructions, call each function only with its off value and tell the person. Do the same if something fails and the line `fail` does not help.
