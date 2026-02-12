import { query, tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import OpenAI from "openai";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { GameDesign } from "../schemas/game-design.js";

function createDalleMcpServer() {
  const openai = new OpenAI();

  return createSdkMcpServer({
    name: "dalle",
    version: "1.0.0",
    tools: [
      tool(
        "generate_image",
        "Generate a pixel art game asset using DALL-E 3 and save it as PNG",
        {
          prompt: z
            .string()
            .describe("Detailed DALL-E prompt for the game asset"),
          output_path: z
            .string()
            .describe("Absolute file path to save the PNG image"),
          size: z
            .enum(["1024x1024", "1024x1792", "1792x1024"])
            .default("1024x1024")
            .describe("Image dimensions"),
        },
        async (args) => {
          try {
            const response = await openai.images.generate({
              model: "dall-e-3",
              prompt: args.prompt,
              n: 1,
              size: args.size,
              response_format: "b64_json",
              quality: "standard",
            });

            const imageData = response.data?.[0]?.b64_json;
            if (!imageData) {
              return {
                content: [
                  { type: "text" as const, text: "Error: No image data returned from DALL-E" },
                ],
              };
            }

            // Ensure directory exists
            await mkdir(path.dirname(args.output_path), { recursive: true });
            await writeFile(args.output_path, Buffer.from(imageData, "base64"));

            return {
              content: [
                {
                  type: "text" as const,
                  text: `Image generated and saved to ${args.output_path}`,
                },
              ],
            };
          } catch (err: any) {
            return {
              content: [
                {
                  type: "text" as const,
                  text: `DALL-E error: ${err.message}. You should create a placeholder instead.`,
                },
              ],
            };
          }
        },
      ),
    ],
  });
}

const SYSTEM_PROMPT = `You are a game asset artist. Generate art assets for a game using the generate_image tool.

WORKFLOW:
1. Read the game design to understand visual style and required assets
2. For each art asset, call generate_image with a detailed prompt
3. If DALL-E fails, note the failure — placeholder ColorRect nodes are already in the scenes

PROMPT ENGINEERING FOR DALL-E:
- Always include the visual style from the game design
- Include: "pixel art, game asset, top-down view, solid colored background, centered"
- Be specific about colors, shapes, and style
- Keep prompts under 200 words
- Request clean, simple designs suitable for small game sprites

Save all images to the assets/ directory inside the project.`;

export async function runArtist(
  design: GameDesign,
  outputDir: string,
): Promise<void> {
  if (!process.env.OPENAI_API_KEY) {
    console.log("  Skipping art generation (OPENAI_API_KEY not set)");
    console.log("  Game will use ColorRect placeholder graphics");
    return;
  }

  if (design.art_assets.length === 0) {
    console.log("  No art assets defined in game design");
    return;
  }

  const assetsDir = path.join(outputDir, "assets");
  await mkdir(assetsDir, { recursive: true });

  const assetList = design.art_assets
    .map(
      (a) =>
        `- ${a.name}.png (${a.size}): "${a.prompt}"`,
    )
    .join("\n");

  const userPrompt = `Generate art assets for "${design.title}" (${design.visual_style} style).

Assets directory: ${assetsDir}/

Required assets:
${assetList}

For each asset, call generate_image with:
- A detailed prompt incorporating the "${design.visual_style}" style
- output_path set to ${assetsDir}/{asset_name}.png
- size "1024x1024" (will be scaled down in-engine)

Generate all assets now.`;

  console.log(`  Generating ${design.art_assets.length} art assets...`);

  const dalleMcp = createDalleMcpServer();
  let cost = 0;

  for await (const message of query({
    prompt: userPrompt,
    options: {
      systemPrompt: SYSTEM_PROMPT,
      model: "claude-sonnet-4-5-20250929",
      allowedTools: ["mcp__dalle__generate_image"],
      mcpServers: { dalle: dalleMcp },
      maxTurns: design.art_assets.length * 2 + 2,
      permissionMode: "bypassPermissions",
    },
  })) {
    if (message.type === "assistant" && message.message?.content) {
      for (const block of message.message.content) {
        if (block.type === "tool_use") {
          const assetPath = (block.input as any)?.output_path ?? "";
          console.log(`  [DALL-E] ${path.basename(assetPath)}`);
        }
      }
    }
    if (message.type === "result") {
      cost = (message as any).total_cost_usd ?? 0;
      if (message.subtype !== "success") {
        console.log(`  Artist agent issue: ${message.subtype} (non-fatal)`);
      }
    }
  }

  console.log(`  Artist complete. Cost: $${cost.toFixed(4)}`);
}
