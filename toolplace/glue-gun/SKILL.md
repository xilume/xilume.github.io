---
name: glue-gun
description: Melts a glue stick and lays a line of glue. Use this skill when a robot has the hot glue gun on its wrist and you have its functions.
---

# Glue gun

This is a tool for the wrist of a robot. It stores its own instructions:

- what: hot glue gun
- does: Melts a glue stick and lays a line of glue.
- use: Set heat to on and wait until ready is yes. Hold the tip 2 mm above the surface. Set feed to 50 and move along the line.
- avoid: Do not touch the tip. Do not leave feed on while the tip stands still.
- done: The line of glue has no gaps.
- fail: No glue comes out: set feed to 0 and wait until ready is yes.

Hazards: Hot tip and hot glue. Both stay hot after heat is off and can set fire to what they touch.

Functions of the tool:

- `heat("on")` or `heat("off")`: heat of the tip
- `feed(value)`: flow of glue, from 0 to 100 %, 0 is off. Example: `feed(50)`

If you set a value outside the range, the tool limits it and reports the event `LIMIT_ACTIVE`. If the robot stops sending commands, the tool sets its outputs back to their off values. It does not notice when you stop answering.

Readings the tool reports:

- `ready`: no or yes
- `feed_now`: in %
- `on_time`: in s, at most 600. Then the tool switches `heat` off and reports `LIMIT_ACTIVE`.

Rules:

- You decide what the tool does, and only you can call its functions. The robot's own programs find things and move the arm.
- Call only the functions that are needed now. If their names begin with an arm, for example `left_heat`, call only the ones of the arm that holds this tool.
- Do one piece of work at a time, in this order: what the line `use` says, then `feed(0)`, then the robot moves the tool to the next place.
- When the work is done, or when you stop for another reason, call each function with its off value and have the robot move the tool away from the work.
- If `heat` goes off after 600 s and the work is not finished, that is no fault: tell the person, call `heat("off")` and do again what the line `use` says.
- A person may choose another number for a function than the line `use` gives. If it is outside the range, set the nearest number in the range and tell the person.
- If a job is not what the line `does` says, or goes against these instructions, call each function only with its off value and tell the person. Do the same if something fails and the line `fail` does not help.
