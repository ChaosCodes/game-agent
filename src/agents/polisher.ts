import { query } from "@anthropic-ai/claude-agent-sdk";
import { existsSync } from "node:fs";
import path from "node:path";
import type { GameDesign } from "../schemas/game-design.js";

const SYSTEM_PROMPT = `You are a game polish specialist for Godot 4.x. Your job is to improve an existing game project by adding "juice" — visual feedback, particles, screen effects, sound, and UI improvements.

Read ALL existing .tscn and .gd files first to understand the current state, then make targeted improvements.

## POLISH CHECKLIST (in priority order)

### 1. Asset Integration (if assets/ has .png files)
- Replace ColorRect placeholder nodes with Sprite2D + texture
- In .tscn: change type="ColorRect" to type="Sprite2D", remove offset_*, add texture = ExtResource("id")
- Add [ext_resource type="Texture2D" path="res://assets/name.png" id="N"]
- Update load_steps count

### 2. Visual Juice
- Add GPUParticles2D for explosions, trails, impacts
- Use simple particle materials (no external textures needed):

[sub_resource type="ParticleProcessMaterial" id="ParticleMat_1"]
direction = Vector3(0, -1, 0)
spread = 45.0
initial_velocity_min = 50.0
initial_velocity_max = 100.0
gravity = Vector3(0, 0, 0)

[node name="Particles" type="GPUParticles2D" parent="."]
emitting = false
amount = 16
process_material = SubResource("ParticleMat_1")
lifetime = 0.5
one_shot = true

### 3. Camera Effects
- Add Camera2D to main scene if not present
- Add screen shake on impacts:
func screen_shake(intensity: float, duration: float):
    var cam = get_viewport().get_camera_2d()
    if cam:
        var tween = create_tween()
        for i in range(int(duration * 30)):
            tween.tween_property(cam, "offset", Vector2(randf_range(-1,1), randf_range(-1,1)) * intensity, 0.03)
        tween.tween_property(cam, "offset", Vector2.ZERO, 0.05)

### 4. UI Improvements
- Score display with Tween animation on change
- Health bar using ProgressBar or ColorRect
- Game over screen with restart option
- Simple title/start screen

### 5. Difficulty Scaling
- Increase spawn rate or speed over time
- Wave-based progression if applicable

## RULES
- Read files before editing — use Read tool first
- Use Edit tool for targeted changes (not Write to overwrite entire files)
- Keep changes minimal and surgical
- Don't break existing functionality
- Update load_steps when adding ext_resource/sub_resource
- Test that signal connections still work after edits`;

export async function runPolisher(
  design: GameDesign,
  outputDir: string,
): Promise<void> {
  // Check if any art assets were generated
  const assetsDir = path.join(outputDir, "assets");
  const hasAssets = existsSync(assetsDir);

  const userPrompt = `Polish the Godot project at: ${outputDir}/

Game: "${design.title}" (${design.genre})
Visual style: ${design.visual_style}
${hasAssets ? "Art assets ARE available in assets/ directory — integrate them." : "No art assets available — skip asset integration, focus on other polish."}

Steps:
1. Read ALL .tscn and .gd files to understand the current project
2. ${hasAssets ? "Replace ColorRect placeholders with Sprite2D + generated textures" : "Skip (no assets)"}
3. Add visual juice: particles for key events, screen shake on impacts
4. Improve UI: animated score, health display, game over screen with restart
5. Add difficulty scaling if not already present

Use Glob to find all files, Read to understand them, then Edit to make targeted improvements.`;

  console.log("  Polishing game...");
  let cost = 0;

  for await (const message of query({
    prompt: userPrompt,
    options: {
      systemPrompt: SYSTEM_PROMPT,
      model: "claude-opus-4-6",
      allowedTools: ["Read", "Edit", "Write", "Glob", "Grep"],
      cwd: outputDir,
      maxTurns: 60,
      permissionMode: "bypassPermissions",
    },
  })) {
    if (message.type === "assistant" && message.message?.content) {
      for (const block of message.message.content) {
        if (block.type === "tool_use" && (block.name === "Edit" || block.name === "Write")) {
          const filePath = (block.input as any)?.file_path ?? "";
          const relative = filePath.replace(outputDir + "/", "");
          console.log(`  [${block.name}] ${relative}`);
        }
      }
    }
    if (message.type === "result") {
      cost = (message as any).total_cost_usd ?? 0;
      if (message.subtype !== "success") {
        console.log(`  Polisher issue: ${message.subtype} (non-fatal)`);
      }
    }
  }

  console.log(`  Polish complete. Cost: $${cost.toFixed(4)}`);
}
