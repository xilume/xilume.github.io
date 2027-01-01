# The film of the homepage

A loop of 90.70 s, drawn in the browser with three.js. A robot with two arms and no hands does one job in each of five rooms. On each wrist sits a black ring, the base: Basalt, made by Xilume. Each electric tool locks onto it and works on the calls of a language model; the robot's own programs move the arms.

| Room | Begins at | What a person asks for | Right wrist | Left wrist |
|---|---|---|---|---|
| `bench` | 0 s | Tighten the legs of this stool | screwdriver | work light |
| `lab` | 17.09 s | Light these four vials and add dye | pipette | work light |
| `home` | 31.69 s | Iron this shirt | clothes iron | work light |
| `kitchen` | 47.59 s | Cut two slices off this melon | carving knife | soft gripper |
| `craft` | 69.60 s | Glue the roof on this house | glue gun | soft gripper |

Right is the robot's own right: the viewer sees it on the left. The sources stand in this folder: change the film here. Browsers load `stage/`, the same modules without notes and blanks. `stage/geo.mjs` and `stage/rig.mjs` have no source here, because other pages use them too. The head of each module says how it is used, with units and axes.

    player.mjs      puts everything together and draws it; the only module that a page loads
    film.mjs        the film as data: places, seconds, words and values, camera, light of the rooms
    clock.mjs       plays film.mjs; a visitor can choose a room at any moment
    motion.mjs      moves of wrists and camera, and the scripts that start them
    arms.mjs        from the place of a tool to the seven joint angles of an arm
    actor.mjs       the robot of the film: its body, a base on each wrist, the tool on each base
    robot.mjs       the shape of the robot
    tools.mjs       the shapes of the seven tools and of the base
    mark.mjs        the wordmark on the base
    words.mjs       the call on an arm, and the blue line that brings it
    rooms.mjs       worktop, holders, walls, and the pictures behind the robot, /images/stage/<room>.webp
    stool.mjs       the things in bench
    lab.mjs         the things in lab
    shirt.mjs       the things in home
    melon.mjs       the things in kitchen
    house.mjs       the things in craft
    view.mjs        from the scene to the canvas: shadows, depth of field, glow, tone, levels of quality
    materials.mjs   the materials of all things
    moods.mjs       the light of a room as a list of lamps
    light.mjs       the light of the five rooms, built on moods.mjs
    effects.mjs     the work light, its beam with dust, the blue line round the base

**In the page.** `home.js` imports `/stage/player.mjs`: by itself in a window of 1000 px and more with a mouse, without reduced motion and data saving, else after a tap. It makes `new Player(canvas, { text })` and waits for `build()`. From `F` of the player it takes `ROOMS`, `LENGTH`, `CALLS`, `TOOLS`, `brings()` and `writes()`, for the calls and the bars under the picture. Then it calls `play()`, `pause()` and `pick(room)`; for a room that is chosen before the film moves, `until(room)` and `show(second)`. It reads `state()` ten times a second while the film runs, and after every event. The event is `xl-stage` on the document, and `e.detail.type` says what happened: with `moves` the film takes the place of the still picture, `playing` and `paused` set the button, and after `lost` the still pictures come back. Both pages name every module in a line `modulepreload`; a new module needs such a line too, and the test tells you when it is missing.

- **A word or a value.** In film.mjs: `labels` of the room, `fn` and `v` of a call. Both have to stand in the `tool.json` of the tool. The film calls the tools `driver`, `torch`, `iron`, `knife` and `glue`; their files are in `toolplace/screwdriver/`, `work-light/`, `clothes-iron/`, `carving-knife/` and `glue-gun/`. What a person asks for is `request`. `index.html` and `zh-cn/index.html` have the same calls and requests in `data-rooms` and in their text: change them as well, the test compares `data-rooms` and the buttons with the film.
- **A second.** The keys of a room count on its own clock. `on` of a call has to fit the gesture that needs it. When a room gets longer, `at` of every room after it and `LENGTH` grow by as much.
- **A picture of the camera.** `camera` of the room: `t` is the point it looks at, `w` and `h` are the metres round it that have to be seen, `az` and `el` say from where; `pw`, `ph` and `go` are for a phone.
- **The still pictures of the pages.** `images/home/stage-*.webp` and `tall-*.webp` are seconds of the film. Make them again when something changes there, see "One still picture" below. `stage-start` (second 0), `stage-bench` and `tall-bench` (`STILL.at`) have the camera of the film. The others have cameras of their own, so that the robot stands at the same place in all rooms:

  | Picture | Second | `t` | `w`, `h` | `az`, `el` |
  |---|---|---|---|---|
  | `stage-lab` | 27.74 | 0.02, 0.382, -0.2 | 0.98, 0.98 | -0.14, 0.18 |
  | `stage-home` | 42.1 | 0.08, 0.382, -0.2 | 0.98, 0.98 | -0.14, 0.18 |
  | `stage-kitchen` | 60.6 | -0.085, 0.382, -0.2 | 0.98, 0.98 | -0.14, 0.18 |
  | `stage-craft` | 83.15 | 0.01, 0.382, -0.2 | 0.98, 0.98 | -0.14, 0.18 |
  | `tall-lab` | 27.74 | 0.13, 0.262, -0.08 | 0.72, 0.57 | 0.05, 0.2 |
  | `tall-home` | 42.1 | -0.01, 0.215, -0.14 | 0.86, 0.6 | -0.08, 0.2 |
  | `tall-kitchen` | 60.6 | -0.13, 0.27, -0.12 | 0.88, 0.62 | 0.05, 0.22 |
  | `tall-craft` | 83.15 | -0.03, 0.228, -0.115 | 0.8, 0.57 | 0.04, 0.24 |

**The other pictures of the homepage.** They show the same robot, tools and base with traced light. Their scenes are not in this repository, they are kept with the design files of the homepage. When a tool or the base gets another shape, these pictures have to be made again as well:

| In `images/home/` | What it shows | Where it stands |
|---|---|---|
| `duel*` | the same drill in a hand and on a wrist | `#wrist` |
| `skill/*` | the poster in parts: worktop, arm, tool, work, and the signs of the calls | `#skill` |
| `tool-*` | one tool on the wrist, beside the words that are stored in it | `#skill` |
| `slice-*` | the five electric tools at work; ring, wrist and edge of the table stand at the same place in all five | row of five tools |
| `open*`, `apart*` | the open ring with its contacts; wrist, base and tool pulled apart | `#setup` |
| `sum.webp`, `ring.webp` | four robots, six tools and the base for the drawing of 24 and 10 | `#setup` |
| `day*`, `lock/*` | the base by day, and the click in nine pictures | `#tools` |
| `table-*` | the next 35 tools | `#tools` |
| `last-on*`, `last-off*` | the evening, with the work light on and off | `#start` |

A name that ends in `-s` or `-p` is the one for a phone, one that ends in `-l` or `-w` is for sharp and for wide screens. In `skill/` only `-p` is for a phone: there `-s` is the shadow of a part, `signs-l` the letters in the light, `melon-l` and `melon-r` the two halves. All are WebP with a quality of 84 to 90.

After every change, in the root folder of the repository, with Node.js 24:

    node scripts/build-stage.mjs      packs this folder into stage/. With --check it writes nothing and says what is old
    node scripts/test-stage.mjs       checks the calls, the joints and the speed of the arms, the words of the five tools
                                      on the two homepages, and that stage/ belongs to these sources

**One second of the film.** Start `python3 -m http.server 8000 --bind 127.0.0.1` in the root folder, open `http://127.0.0.1:8000/404.html` and put these lines into the console of the browser. They load this folder, so a change is seen before it is packed: switch the cache off in the network panel of the browser, reload the page and put the lines in again. `film.play()` lets the film run on from there.

    const { Player } = await import('/scripts/stage/player.mjs'), canvas = document.body.appendChild(document.createElement('canvas'));
    canvas.style.cssText = 'position: fixed; inset: 0; z-index: 99; width: 100%; height: 100%';
    const film = new Player(canvas); await film.build(); await film.until('kitchen'); film.show(52.7);

**One still picture.** The same page and the first two lines from above, in a window of 1364 x 1000 px for `stage-*` and of 600 x 440 px for `tall-*`, then these lines. They give `stage-home` with its call on the arm:

    const more = 1.3928, second = 42.1, view = { t: [0.08, 0.382, -0.2], w: 0.98, h: 0.98, az: -0.14, el: 0.18 };
    const film = new Player(canvas, { still: true, quality: 0, fov: 2 * Math.atan(Math.tan(10.5 * Math.PI / 180) * more) * 180 / Math.PI });
    const works = film.works.bind(film); film.works = (t, shot) => ({ ...shot, say: works(t, shot).say });
    await film.build(); await film.whole;
    film.show(second, { ...view, h: Math.max(view.w, view.h) * more, glow: Math.max(film.F.glow(second), 0.5) });

`more` says how many times higher the picture is than the view: it shows more round it, so that it fills a window of another shape. It is 1.1 for `tall-*`, and their `view` also has `alone: true`. For `stage-bench` and `tall-bench` the second is `film.F.STILL.at`, the view `film.F.STILL.desktop` or `film.F.STILL.phone`; for `stage-start` they are 0 and `film.F.camera(0)`, in a window of 1705 x 1250 px. The wider lens (`fov`) keeps the camera at its place. Without the line `works` the player takes the camera of the film, for the second in which the call stands on the arm.
