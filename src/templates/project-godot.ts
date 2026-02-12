import type { GameDesign } from "../schemas/game-design.js";

/**
 * Generate the content of project.godot from a game design.
 * This produces a minimal but functional Godot 4.x project file.
 */
export function generateProjectGodot(design: GameDesign): string {
  const inputActions = generateInputActions(design.controls);

  return `; Engine configuration file.
; It's best edited using the editor UI and not directly,
; since the parameters that go here are not all obvious.
;
; Format:
;   [section] ; section goes between []
;   param=value ; assign values to parameters

config_version=5

[application]

config/name="${design.title}"
run/main_scene="res://main.tscn"
config/features=PackedStringArray("4.3")

[display]

window/size/viewport_width=1280
window/size/viewport_height=720
window/stretch/mode="canvas_items"

[input]

${inputActions}

[rendering]

renderer/rendering_method="gl_compatibility"
`;
}

// Godot keycodes for common keys
const KEYCODE_MAP: Record<string, number> = {
  w: 87,
  a: 65,
  s: 83,
  d: 68,
  up: 4194320,
  down: 4194322,
  left: 4194319,
  right: 4194321,
  space: 32,
  enter: 4194309,
  escape: 4194305,
  shift: 4194325,
  ctrl: 4194326,
  tab: 4194306,
  e: 69,
  q: 81,
  r: 82,
  f: 70,
  "1": 49,
  "2": 50,
  "3": 51,
};

function generateInputActions(controls: Record<string, string>): string {
  const actionMap: Record<string, number[]> = {};

  // Standard WASD + arrow movement
  const moveDesc = controls.move?.toLowerCase() ?? "";
  if (moveDesc.includes("wasd") || moveDesc.includes("arrow")) {
    actionMap["move_up"] = [KEYCODE_MAP["w"], KEYCODE_MAP["up"]];
    actionMap["move_down"] = [KEYCODE_MAP["s"], KEYCODE_MAP["down"]];
    actionMap["move_left"] = [KEYCODE_MAP["a"], KEYCODE_MAP["left"]];
    actionMap["move_right"] = [KEYCODE_MAP["d"], KEYCODE_MAP["right"]];
  }

  // Other controls
  for (const [action, keyDesc] of Object.entries(controls)) {
    if (action === "move") continue;
    const keys = keyDesc
      .toLowerCase()
      .split(/[\/,+\s]+/)
      .map((k) => k.trim())
      .filter(Boolean);
    const keycodes: number[] = [];
    for (const key of keys) {
      const code = KEYCODE_MAP[key];
      if (code !== undefined) keycodes.push(code);
    }
    if (keycodes.length > 0) {
      actionMap[action] = keycodes;
    }
  }

  return Object.entries(actionMap)
    .map(([action, keycodes]) => {
      const events = keycodes
        .map((k) => `Object(InputEventKey,"keycode":${k})`)
        .join(", ");
      return `${action}={ "deadzone": 0.2, "events": [${events}] }`;
    })
    .join("\n");
}
