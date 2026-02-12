import { query } from "@anthropic-ai/claude-agent-sdk";
import { findGodot } from "../utils/godot-cli.js";
import type { GameDesign } from "../schemas/game-design.js";

const SYSTEM_PROMPT = `You are a QA engineer for Godot 4.x games. Validate the generated game project and fix any issues.

## VALIDATION CHECKLIST

### 1. Project Structure
- project.godot exists and has valid config_version=5
- run/main_scene points to an existing .tscn file
- All .tscn files referenced in project exist

### 2. Scene File Validation (.tscn)
For each .tscn file:
- [gd_scene] header has correct load_steps count
- All ExtResource("id") references match an [ext_resource] with that id
- All SubResource("id") references match a [sub_resource] with that id
- All ext_resource paths (res://xxx) point to files that exist
- Root node has no parent attribute
- All child nodes have valid parent paths
- Physics bodies (CharacterBody2D, Area2D, etc.) have CollisionShape2D children

### 3. GDScript Validation (.gd)
For each .gd file:
- extends clause matches the node type it's attached to
- All preload("res://xxx") paths exist
- No references to undefined variables or functions
- Input actions used (Input.is_action_pressed("xxx")) match project.godot [input] section
- Signal connections reference existing methods

### 4. Resource Consistency
- No orphan .gd files (every script should be referenced by a .tscn)
- No missing referenced files
- All groups used in is_in_group() match add_to_group() calls

### 5. Godot Headless Validation (if available)
- Run: godot --headless --editor --quit --path <project_dir>
- Check output for parse errors, missing resources, script errors
- Fix any issues found

## FIX STRATEGY
When you find issues:
1. Fix load_steps counts
2. Fix missing CollisionShape2D nodes
3. Fix broken resource references
4. Fix signal connection errors
5. Fix GDScript syntax errors

Use Edit for small fixes, Write only when a file needs major restructuring.
After fixing, verify the fix by reading the file again.

## OUTPUT
After validation and fixes, summarize findings in a brief report.`;

export async function runQA(
  design: GameDesign,
  outputDir: string,
): Promise<string> {
  const godot = findGodot();
  const hasGodot = godot !== null;

  const userPrompt = `Validate and fix the Godot project at: ${outputDir}/

Game: "${design.title}"
Expected scenes: ${design.scenes.join(", ")}

${hasGodot ? `Godot is available at: ${godot}\nRun headless validation: "${godot}" --headless --editor --quit --path "${outputDir}" 2>&1` : "Godot is NOT installed — skip headless validation, do file-based checks only."}

Steps:
1. Glob to find ALL .tscn, .gd, and .godot files
2. Read project.godot — verify main_scene and input actions
3. Read each .tscn — verify load_steps, resource IDs, node structure, collision shapes
4. Read each .gd — verify extends, preloads, input actions, signal handlers
5. Cross-reference: all res:// paths point to existing files
6. ${hasGodot ? "Run Godot headless validation and check for errors" : "Skip headless validation"}
7. Fix any issues found
8. Summarize findings

Be thorough but efficient. Fix issues as you find them.`;

  console.log("  Running QA validation...");
  let cost = 0;
  let report = "";

  for await (const message of query({
    prompt: userPrompt,
    options: {
      systemPrompt: SYSTEM_PROMPT,
      model: "claude-opus-4-6",
      allowedTools: ["Read", "Edit", "Write", "Glob", "Grep", "Bash"],
      cwd: outputDir,
      maxTurns: 40,
      permissionMode: "bypassPermissions",
    },
  })) {
    if (message.type === "assistant" && message.message?.content) {
      for (const block of message.message.content) {
        if (block.type === "tool_use") {
          if (block.name === "Edit" || block.name === "Write") {
            const filePath = (block.input as any)?.file_path ?? "";
            const relative = filePath.replace(outputDir + "/", "");
            console.log(`  [QA Fix] ${relative}`);
          }
        }
      }
    }
    if (message.type === "result") {
      cost = (message as any).total_cost_usd ?? 0;
      report = (message as any).result ?? "";
      if (message.subtype !== "success") {
        console.log(`  QA issue: ${message.subtype}`);
      }
    }
  }

  console.log(`  QA complete. Cost: $${cost.toFixed(4)}`);
  return report;
}
