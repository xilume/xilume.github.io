/* The example tools shown on the site, as a ToolIF host reads them.
   card: the tool's own card text, word for word. bbox, com and site: metres, origin on the mount face.
   hazards: what can hurt a person while the tool works. residual: what still can after it is switched off.
   site.press: newton, least and most. site.distance: metres between the working part and the work, least and most.
   shape: the key of the tool's point shape in shapes.js. view: starting yaw and pitch of the drawing.
   flat: drawn lying along the screen, as the tool is held when it works. */
window.XL_TOOLS = {
  iron: {
    label: { en: "Clothes iron", zh: "熨斗" },
    level: 2,
    card: {
      what: "electric clothes iron",
      does: "Flattens fabric with a heated flat plate.",
      use: "Set heat to on. Press the sole flat on the fabric. Move in slow straight strokes.",
      avoid: "Do not touch skin or plastic with the sole. Do not leave the sole on one place for more than 3 s.",
      done: "The fabric is flat and has no wrinkles.",
      fail: "Heat goes off after 60 s: set heat to off, then set heat to on."
    },
    hazards: { en: "Hot surface.", zh: "高温表面" },
    residual: { en: "It stays hot after heat is off. Can set fire to what it touches.", zh: "关闭加热后仍然烫，可能引燃接触到的东西" },
    mass: 0.76,
    com: [0, 0, 0.09],
    bbox: [[-0.05, -0.118, 0], [0.05, 0.118, 0.124]],
    shape: "iron",
    view: [-1.2, 0.2],
    site: { name: "sole", kind: "plane", at: [0, 0, 0.124], size: [0.1, 0.2], press: [2, 15], speed: 0.15, dwell: 3 },
    act: [{ name: "heat", kind: "switch", labels: ["off", "on"] }],
    obs: [
      { name: "heat_on", kind: "state", of: "heat", labels: ["off", "on"] },
      { name: "on_time", kind: "timer", of: "heat", unit: "s", max: 60 }
    ]
  },
  knife: {
    label: { en: "Carving knife", zh: "电动刀" },
    level: 2,
    card: {
      what: "electric carving knife",
      does: "Cuts food with two serrated blades that slide back and forth.",
      use: "Set speed to 60. Rest the blade on the food. Move down slowly and let the blades do the cutting.",
      avoid: "Do not touch the blades. Do not cut bone, metal or frozen food. Do not press harder than 20 N.",
      done: "The food is cut all the way through.",
      fail: "The motor stops after 60 s: set speed to 0, then set speed again."
    },
    hazards: { en: "Moving blade.", zh: "刀片会动" },
    residual: { en: "The edge stays sharp when stopped.", zh: "停下后刀刃仍然锋利" },
    mass: 0.62,
    com: [0, 0, 0.12],
    bbox: [[-0.03, -0.03, 0], [0.03, 0.03, 0.44]],
    shape: "knife",
    flat: true,
    view: [-0.22, 0.26],
    site: { name: "blade", kind: "edge", at: [0, 0.012, 0.34], size: [0.2, 0.002], press: [1, 20], speed: 0.05, dwell: 5 },
    act: [{ name: "speed", kind: "level", unit: "%", min: 0, max: 100 }],
    obs: [
      { name: "speed_now", kind: "follow", of: "speed", unit: "%" },
      { name: "supply_v", kind: "fixed", value: 24, digits: 1, unit: "V" },
      { name: "on_time", kind: "timer", of: "speed", unit: "s", max: 60 }
    ]
  },
  driver: {
    label: { en: "Screwdriver", zh: "电动螺丝刀" },
    level: 2,
    card: {
      what: "electric screwdriver",
      does: "Turns a screw with a bit until the screw is tight.",
      use: "Put the bit in the screw head. Set turn to 100. Follow the screw down until its head is flat with the surface.",
      avoid: "Do not start turning before the bit is in the screw head. Do not press harder than 30 N.",
      done: "The screw head is flat with the surface.",
      fail: "The bit slips out of the head: set turn to 0, lift, and put the bit in again."
    },
    hazards: { en: "Rotating bit.", zh: "批头旋转" },
    mass: 0.41,
    com: [0, 0, 0.085],
    bbox: [[-0.03, -0.03, 0], [0.03, 0.03, 0.235]],
    shape: "driver",
    view: [-0.5, 0.2],
    site: { name: "bit", kind: "point", at: [0, 0, 0.235], press: [2, 30] },
    act: [{ name: "turn", kind: "level", unit: "%", min: 0, max: 100 }],
    obs: [
      { name: "turn_now", kind: "follow", of: "turn", unit: "%" },
      { name: "supply_v", kind: "fixed", value: 24, digits: 1, unit: "V" },
      { name: "on_time", kind: "timer", of: "turn", unit: "s", max: 60 }
    ]
  },
  torch: {
    label: { en: "Work light", zh: "工作灯" },
    level: 2,
    card: {
      what: "work light",
      does: "Lights the place it points at.",
      use: "Point the lens at the place to light. Keep it 100 to 400 mm away. Set light to 80.",
      avoid: "Do not point the lens at eyes or cameras. Do not cover the lens while the light is on.",
      done: "The place is bright and its details can be seen.",
      fail: "The light goes off after 300 s: set light to 0, wait 60 s, then set light again."
    },
    hazards: { en: "Bright light.", zh: "强光" },
    mass: 0.24,
    com: [0, 0, 0.07],
    bbox: [[-0.031, -0.031, 0], [0.031, 0.031, 0.152]],
    shape: "torch",
    view: [-0.6, 0.25],
    site: { name: "lens", kind: "plane", at: [0, 0, 0.152], size: [0.052, 0.052], distance: [0.1, 0.4] },
    act: [{ name: "light", kind: "level", unit: "%", min: 0, max: 100 }],
    obs: [
      { name: "light_now", kind: "follow", of: "light", unit: "%" },
      { name: "on_time", kind: "timer", of: "light", unit: "s", max: 300 }
    ]
  },
  glue: {
    label: { en: "Glue gun", zh: "热熔胶枪" },
    level: 2,
    card: {
      what: "hot glue gun",
      does: "Melts a glue stick and lays a line of glue.",
      use: "Set heat to on and wait until ready is yes. Hold the tip 2 mm above the surface. Set feed to 50 and move along the line.",
      avoid: "Do not touch the tip. Do not leave feed on while the tip stands still.",
      done: "The line of glue has no gaps.",
      fail: "No glue comes out: set feed to 0 and wait until ready is yes."
    },
    hazards: { en: "Hot tip and hot glue.", zh: "胶嘴和胶都很烫" },
    residual: { en: "Both stay hot after heat is off and can set fire to what they touch.", zh: "关闭加热后仍然烫，可能引燃接触到的东西" },
    mass: 0.38,
    com: [0, 0, 0.08],
    bbox: [[-0.03, -0.03, 0], [0.03, 0.03, 0.2]],
    shape: "glue",
    view: [-0.5, 0.2],
    site: { name: "tip", kind: "point", at: [0, 0, 0.2], speed: 0.04 },
    act: [{ name: "heat", kind: "switch", labels: ["off", "on"] }, { name: "feed", kind: "level", unit: "%", min: 0, max: 100 }],
    obs: [
      { name: "ready", kind: "state", of: "heat", labels: ["no", "yes"] },
      { name: "feed_now", kind: "follow", of: "feed", unit: "%" },
      { name: "on_time", kind: "timer", of: "heat", unit: "s", max: 600 }
    ]
  }
};
