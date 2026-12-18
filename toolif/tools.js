/* The two tools shown on the site, as a ToolIF host reads them.
   card: the tool's own card text, word for word. bbox, com and site: metres, origin on the mount face.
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
  }
};
