import { query } from "@anthropic-ai/claude-agent-sdk";
import type { GameDesign } from "../schemas/game-design.js";

const SYSTEM_PROMPT = `You are an expert Godot 4.x game developer. Generate a complete, runnable Godot project from a game design document.

Write ALL files using the Write tool with absolute paths as specified.

## GODOT 4.x .TSCN FORMAT

Scene files use a text-based format. You MUST follow this exact syntax:

### Header
[gd_scene load_steps=N format=3]
- N = total count of [ext_resource] + [sub_resource] sections
- If there are no ext_resource or sub_resource, use load_steps=1
- format=3 is required for Godot 4.x

### External Resources (scripts, textures)
[ext_resource type="Script" path="res://player.gd" id="1"]
[ext_resource type="PackedScene" path="res://bullet.tscn" id="2"]
- id must be a unique string (use sequential numbers: "1", "2", "3")
- Referenced in nodes as: ExtResource("1")

### Sub Resources (inline shapes, materials)
[sub_resource type="CircleShape2D" id="CircleShape2D_1"]
radius = 20.0

[sub_resource type="RectangleShape2D" id="RectangleShape2D_1"]
size = Vector2(32, 64)
- id must be unique strings
- Referenced in nodes as: SubResource("CircleShape2D_1")

### Nodes
[node name="Player" type="CharacterBody2D"]
script = ExtResource("1")
position = Vector2(640, 360)

[node name="Visual" type="ColorRect" parent="."]
offset_left = -16.0
offset_top = -16.0
offset_right = 16.0
offset_bottom = 16.0
color = Color(0, 0.5, 1, 1)

[node name="Collision" type="CollisionShape2D" parent="."]
shape = SubResource("RectangleShape2D_1")

[node name="Child" type="Node2D" parent="Visual"]

- First node is root (no parent attribute)
- parent="." = direct child of root
- parent="NodeName" = child of that node
- parent="Parent/Child" = nested path

### Signal Connections
[connection signal="body_entered" from="." to="." method="_on_body_entered"]
[connection signal="area_entered" from="HitBox" to="." method="_on_hit"]

## PROJECT.GODOT FORMAT

config_version=5

[application]
config/name="Game"
run/main_scene="res://main.tscn"
config/features=PackedStringArray("4.3")

[display]
window/size/viewport_width=1280
window/size/viewport_height=720
window/stretch/mode="canvas_items"

[input]
move_up={ "deadzone": 0.2, "events": [Object(InputEventKey,"keycode":87), Object(InputEventKey,"keycode":4194320)] }
shoot={ "deadzone": 0.2, "events": [Object(InputEventKey,"keycode":32)] }

[rendering]
renderer/rendering_method="gl_compatibility"

## CRITICAL RULES

1. PLACEHOLDER GRAPHICS: Use ColorRect for ALL visuals. Set color and offset_left/top/right/bottom to size it. Do NOT reference any .png/.svg files.
2. COLLISION SHAPES: Every CharacterBody2D, Area2D, StaticBody2D, RigidBody2D MUST have a CollisionShape2D child with a shape.
3. LOAD STEPS: Count ext_resource + sub_resource sections accurately. If there's only a script, load_steps=2 (1 ext_resource + 1 for the scene itself). Actually: load_steps = number of ext_resource + sub_resource entries. If 0, omit load_steps or set to 1.
4. UNIQUE IDS: All resource IDs must be unique within a file.
5. GROUPS: Use add_to_group() in _ready() for collision filtering.
6. SCENE INSTANCING: Use preload("res://scene.tscn").instantiate() to spawn entities.
7. INPUT ACTIONS: Use Input.is_action_pressed("action") or Input.is_action_just_pressed("action").
8. SIGNALS: Connect in _ready() with signal_name.connect(method) or use [connection] in .tscn.
9. PHYSICS: Use _physics_process(delta) for movement, move_and_slide() for CharacterBody2D.
10. No @export variables referencing textures/resources that don't exist.

## GDSCRIPT PATTERNS

### CharacterBody2D Movement
extends CharacterBody2D
var speed = 300.0
func _physics_process(delta):
    var dir = Vector2.ZERO
    dir.x = Input.get_axis("move_left", "move_right")
    dir.y = Input.get_axis("move_up", "move_down")
    velocity = dir.normalized() * speed
    move_and_slide()

### Area2D Collision
extends Area2D
func _ready():
    body_entered.connect(_on_body_entered)
    area_entered.connect(_on_area_entered)
func _on_body_entered(body):
    if body.is_in_group("player"):
        body.take_damage(1)
        queue_free()

### Spawning
var enemy_scene = preload("res://enemy.tscn")
func spawn():
    var e = enemy_scene.instantiate()
    e.position = Vector2(randf_range(50, 1230), -50)
    add_child(e)

### Timer
var timer := Timer.new()
func _ready():
    timer.wait_time = 2.0
    timer.timeout.connect(_on_timer)
    add_child(timer)
    timer.start()

### Scene Management
get_tree().reload_current_scene()
get_tree().change_scene_to_file("res://main.tscn")

### Clamping Position
position = position.clamp(Vector2.ZERO, get_viewport_rect().size)

### Screen Size
var screen_size = get_viewport_rect().size

## FILE WRITING ORDER
1. project.godot
2. main.tscn + main.gd (game manager, spawning, score)
3. Player scene + script
4. Other entity scenes + scripts
5. UI scene + script (HUD with score/lives)
6. Any helper scripts

Write EVERY file. Do not skip any. Each .tscn that has game logic needs a corresponding .gd script.`;

export async function runCoder(design: GameDesign, outputDir: string): Promise<void> {
  const scenesDesc = design.scenes.map((s) => `- ${outputDir}/${s}`).join("\n");
  const entitiesDesc = design.entities
    .map((e) => `- ${e.name} (${e.godot_type}): ${e.description}`)
    .join("\n");

  const userPrompt = `Generate a complete Godot 4.x project for this game design:

${JSON.stringify(design, null, 2)}

## OUTPUT DIRECTORY
Write ALL files to: ${outputDir}/
For example: ${outputDir}/project.godot, ${outputDir}/main.tscn, etc.

## REQUIRED FILES
${scenesDesc}
- Script (.gd) files for each scene with game logic

## ENTITIES
${entitiesDesc}

## KEY REQUIREMENTS
- The game must be fully playable with just ColorRect placeholder graphics
- Core mechanic: ${design.core_mechanic}
- Win: ${design.win_condition}
- Lose: ${design.lose_condition}
- Controls: ${Object.entries(design.controls).map(([k, v]) => `${k}: ${v}`).join(", ")}
- Window: 1280x720

Create the project.godot file first (with input mappings), then all scenes and scripts. Make sure the game loop works: player can ${design.core_mechanic}, there's a win condition (${design.win_condition}) and lose condition (${design.lose_condition}).`;

  console.log(`  Generating Godot project in: ${outputDir}`);

  let cost = 0;

  for await (const message of query({
    prompt: userPrompt,
    options: {
      systemPrompt: SYSTEM_PROMPT,
      model: "claude-opus-4-6",
      allowedTools: ["Write", "Read", "Bash", "Glob", "Edit"],
      cwd: outputDir,
      maxTurns: 60,
      permissionMode: "bypassPermissions",
    },
  })) {
    if (message.type === "assistant" && message.message?.content) {
      for (const block of message.message.content) {
        if (block.type === "tool_use" && block.name === "Write") {
          const filePath = (block.input as any)?.file_path ?? "";
          const relative = filePath.replace(outputDir + "/", "");
          console.log(`  [Write] ${relative}`);
        }
      }
    }
    if (message.type === "result") {
      cost = (message as any).total_cost_usd ?? 0;
      if (message.subtype !== "success") {
        throw new Error(`Coder agent failed: ${message.subtype}`);
      }
    }
  }

  console.log(`  Coder complete. Cost: $${cost.toFixed(4)}`);
}
