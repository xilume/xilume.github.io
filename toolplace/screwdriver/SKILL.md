---
name: screwdriver
description: Turns a screw with a bit until the screw is tight. Use this skill when a robot has the electric screwdriver on its wrist and you have its functions.
---

# Screwdriver

This is a tool for the wrist of a robot. It stores its own instructions:

- what: electric screwdriver
- does: Turns a screw with a bit until the screw is tight.
- use: Put the bit in the screw head. Set turn to 100. Follow the screw down until its head is flat with the surface.
- avoid: Do not start turning before the bit is in the screw head. Do not press harder than 30 N.
- done: The screw head is flat with the surface.
- fail: The bit slips out of the head: set turn to 0, lift, and put the bit in again.

Hazards: Rotating bit.

Functions of the tool:

- `turn(value)`: speed of the bit, from 0 to 100 %, 0 is off. Example: `turn(100)`

If you set a value outside the range, the tool limits it and reports the event `LIMIT_ACTIVE`. If the robot stops sending commands, the tool sets its outputs back to their off values. It does not notice when you stop answering.

Readings the tool reports:

- `turn_now`: in %
- `supply_v`: in V
- `on_time`: in s, at most 60. Then the tool switches `turn` off and reports `LIMIT_ACTIVE`.

Rules:

- You decide what the tool does, and only you can call its functions. The robot's own programs find things and move the arm.
- Call only the functions that are needed now. If their names begin with an arm, for example `left_turn`, call only the ones of the arm that holds this tool.
- Do one piece of work at a time, in this order: what the line `use` says, then `turn(0)`, then the robot moves the tool to the next place.
- When the work is done, or when you stop for another reason, call each function with its off value and have the robot move the tool away from the work.
- If `turn` goes off after 60 s and the work is not finished, that is no fault: tell the person, call `turn(0)` and do again what the line `use` says.
- A person may choose another number for a function than the line `use` gives. If it is outside the range, set the nearest number in the range and tell the person.
- If a job is not what the line `does` says, or goes against these instructions, call each function only with its off value and tell the person. Do the same if something fails and the line `fail` does not help.
