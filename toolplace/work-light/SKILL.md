---
name: work-light
description: Lights the place it points at. Use this skill when a robot has the work light on its wrist and you have its functions.
---

# Work light

This is a tool for the wrist of a robot. It stores its own instructions:

- what: work light
- does: Lights the place it points at.
- use: Point the lens at the place to light. Keep it 100 to 400 mm away. Set light to 80.
- avoid: Do not point the lens at eyes or cameras. Do not cover the lens while the light is on.
- done: The place is bright and its details can be seen.
- fail: The light goes off after 300 s: set light to 0, wait 60 s, then set light again.

Hazards: Bright light.

Functions of the tool:

- `light(value)`: brightness, from 0 to 100 %, 0 is off. Example: `light(80)`

If you set a value outside the range, the tool limits it and reports the event `LIMIT_ACTIVE`. If the robot stops sending commands, the tool sets its outputs back to their off values. It does not notice when you stop answering.

Readings the tool reports:

- `light_now`: in %
- `on_time`: in s, at most 300. Then the tool switches `light` off and reports `LIMIT_ACTIVE`.

Rules:

- You decide what the tool does, and only you can call its functions. The robot's own programs find things and move the arm.
- Call only the functions that are needed now. If their names begin with an arm, for example `left_light`, call only the ones of the arm that holds this tool.
- When the work is done, or when you stop for another reason, call each function with its off value and have the robot move the tool away from the work.
- If `light` goes off after 300 s and the work is not finished, that is no fault: tell the person, do what the line `fail` says and go on.
- A person may choose another number for a function than the line `use` gives. If it is outside the range, set the nearest number in the range and tell the person.
- If a job is not what the line `does` says, or goes against these instructions, call each function only with its off value and tell the person. Do the same if something fails and the line `fail` does not help.
