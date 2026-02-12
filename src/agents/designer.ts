import { query } from "@anthropic-ai/claude-agent-sdk";
import { GameDesignSchema, type GameDesign } from "../schemas/game-design.js";

const SYSTEM_PROMPT = `You are a game designer for a game jam. Output ONLY a valid JSON object matching the exact schema below. No markdown, no explanation, no code fences — just raw JSON.

REQUIRED JSON SCHEMA:
{
  "title": "string — game title",
  "genre": "string — e.g. shoot-em-up, platformer, puzzle",
  "core_mechanic": "string — single sentence describing the one core mechanic",
  "entities": [
    {
      "name": "string — entity name like Player, Enemy, Bullet",
      "godot_type": "one of: CharacterBody2D, Area2D, StaticBody2D, RigidBody2D, Node2D, AnimatableBody2D",
      "description": "string — visual description"
    }
  ],
  "interactions": ["string — interaction type, max 3"],
  "win_condition": "string",
  "lose_condition": "string",
  "controls": { "action_name": "key description" },
  "visual_style": "string — art direction",
  "scenes": ["main.tscn", "other.tscn"],
  "art_assets": [
    {
      "name": "snake_case_name",
      "size": "64x64",
      "prompt": "DALL-E prompt for this asset"
    }
  ]
}

CONSTRAINTS:
- entities: 2-5 items
- interactions: 1-3 items
- scenes: 4-7 items, always include "main.tscn" and "ui.tscn"
- art_assets: 3-6 items
- controls must include "move": "WASD / arrow keys"
- godot_type must be exactly one of: CharacterBody2D, Area2D, StaticBody2D, RigidBody2D, Node2D, AnimatableBody2D
- core_mechanic must be a single string, not an object
- Keep scope small — buildable by AI in one pass

EXAMPLE OUTPUT:
{"title":"Star Blaster","genre":"shoot-em-up","core_mechanic":"dodge enemy bullets and shoot back","entities":[{"name":"Player","godot_type":"CharacterBody2D","description":"blue triangle spaceship"},{"name":"Enemy","godot_type":"Area2D","description":"red hexagonal alien"},{"name":"Bullet","godot_type":"Area2D","description":"small yellow circle"}],"interactions":["shoot","dodge","collect"],"win_condition":"survive 3 waves of enemies","lose_condition":"health reaches 0","controls":{"move":"WASD / arrow keys","shoot":"space"},"visual_style":"neon geometric","scenes":["main.tscn","player.tscn","enemy.tscn","bullet.tscn","ui.tscn"],"art_assets":[{"name":"player_ship","size":"64x64","prompt":"pixel art neon blue triangle spaceship, top-down view, transparent background"},{"name":"enemy_basic","size":"48x48","prompt":"pixel art red hexagonal alien ship, top-down view, transparent background"},{"name":"bullet","size":"32x32","prompt":"pixel art small glowing yellow circle projectile, transparent background"}]}

Output ONLY the JSON object. No other text.`;

function extractJSON(text: string): unknown {
  // Try the raw text first
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    try {
      return JSON.parse(trimmed);
    } catch {}
  }

  // Extract from markdown code fence
  const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {}
  }

  // Find first { to last }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {}
  }

  return null;
}

export async function runDesigner(theme: string): Promise<GameDesign> {
  console.log(`  Designing game for theme: "${theme}"`);

  let resultText = "";
  let cost = 0;

  for await (const message of query({
    prompt: `Design a 2D arcade game based on this theme: "${theme}"\n\nOutput ONLY the JSON object. No explanation.`,
    options: {
      systemPrompt: SYSTEM_PROMPT,
      model: "claude-opus-4-6",
      allowedTools: [],
      maxTurns: 2,
      permissionMode: "bypassPermissions",
    },
  })) {
    if (message.type === "result") {
      const msg = message as any;
      resultText = msg.result ?? "";
      cost = msg.total_cost_usd ?? 0;
    }
  }

  if (!resultText) {
    throw new Error("Designer agent returned empty response");
  }

  const parsed = extractJSON(resultText);
  if (!parsed) {
    throw new Error(`Designer agent did not return valid JSON. Response starts with: ${resultText.slice(0, 200)}`);
  }

  const result = GameDesignSchema.parse(parsed);

  console.log(`  Design complete: "${result.title}" (${result.genre})`);
  console.log(`  Entities: ${result.entities.map((e) => e.name).join(", ")}`);
  console.log(`  Scenes: ${result.scenes.join(", ")}`);
  console.log(`  Cost: $${cost.toFixed(4)}`);

  return result;
}
