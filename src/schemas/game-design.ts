import { z } from "zod";

export const EntitySchema = z.object({
  name: z.string().describe("Entity name (e.g. Player, Enemy, Bullet)"),
  godot_type: z
    .enum([
      "CharacterBody2D",
      "Area2D",
      "StaticBody2D",
      "RigidBody2D",
      "Node2D",
      "AnimatableBody2D",
    ])
    .describe("Godot node type for this entity"),
  description: z.string().describe("Visual description for placeholder and art generation"),
});

export const ArtAssetSchema = z.object({
  name: z.string().describe("Asset filename without extension"),
  size: z.string().describe("Pixel dimensions like 64x64"),
  prompt: z.string().describe("DALL-E prompt for generating this asset"),
});

export const GameDesignSchema = z.object({
  title: z.string().describe("Game title"),
  genre: z.string().describe("Game genre (e.g. shoot-em-up, platformer, puzzle)"),
  core_mechanic: z.string().describe("The single core game mechanic"),
  entities: z
    .array(EntitySchema)
    .min(2)
    .max(5)
    .describe("Game entities (2-5)"),
  interactions: z
    .array(z.string())
    .min(1)
    .max(3)
    .describe("Interaction types between entities (1-3)"),
  win_condition: z.string().describe("How the player wins"),
  lose_condition: z.string().describe("How the player loses"),
  controls: z.record(z.string(), z.string()).describe("Control scheme mapping action to keys"),
  visual_style: z.string().describe("Art direction / visual style description"),
  scenes: z.array(z.string()).describe("List of .tscn scene files to generate"),
  art_assets: z.array(ArtAssetSchema).describe("Art assets to generate"),
});

export type GameDesign = z.infer<typeof GameDesignSchema>;
export type Entity = z.infer<typeof EntitySchema>;
export type ArtAsset = z.infer<typeof ArtAssetSchema>;
