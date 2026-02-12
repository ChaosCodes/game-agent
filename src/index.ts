#!/usr/bin/env node

import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { runDesigner } from "./agents/designer.js";
import { runCoder } from "./agents/coder.js";
import { runArtist } from "./agents/artist.js";
import { runPolisher } from "./agents/polisher.js";
import { runQA } from "./agents/qa.js";
import { checkProjectFiles, listProjectFiles, findGodot } from "./utils/godot-cli.js";
import type { GameDesign } from "./schemas/game-design.js";

// ── Types ──

interface StageProgress {
  status: "pending" | "running" | "completed" | "failed";
  duration_ms?: number;
  error?: string;
}

interface Progress {
  theme: string;
  outputDir: string;
  startedAt: string;
  stages: Record<string, StageProgress>;
  files: string[];
  totalDuration_ms?: number;
  totalCost_usd?: number;
  success: boolean;
}

// ── Helpers ──

function slugify(text: string): string {
  // Try ASCII-friendly slug first
  const ascii = text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  if (ascii) return ascii;
  // Fallback for non-ASCII (Chinese, etc.): use timestamp
  return `game-${Date.now()}`;
}

async function promptUser(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function runWithRetry<T>(
  name: string,
  fn: () => Promise<T>,
  progress: Progress,
): Promise<T> {
  const stage: StageProgress = { status: "running" };
  progress.stages[name] = stage;
  const start = Date.now();

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (attempt > 0) {
        console.log(`  Retrying ${name} (attempt ${attempt + 1})...`);
      }
      const result = await fn();
      stage.status = "completed";
      stage.duration_ms = Date.now() - start;
      return result;
    } catch (err: any) {
      if (attempt === 0) {
        console.log(`  ${name} failed: ${err.message}. Retrying...`);
      } else {
        stage.status = "failed";
        stage.duration_ms = Date.now() - start;
        stage.error = err.message;
        throw err;
      }
    }
  }

  // unreachable
  throw new Error(`${name} failed after retries`);
}

function printBanner(stage: string, number: number) {
  console.log(`\n${"━".repeat(60)}`);
  console.log(`  Stage ${number}: ${stage}`);
  console.log(`${"━".repeat(60)}`);
}

// ── Main Pipeline ──

async function main() {
  const theme = process.argv[2] || (await promptUser("Enter game theme: "));
  if (!theme) {
    console.error("No theme provided. Usage: npx tsx src/index.ts \"space shooter\"");
    process.exit(1);
  }

  const projectRoot = path.resolve(
    path.dirname(new URL(import.meta.url).pathname),
    "..",
  );
  const outputDir = path.resolve(projectRoot, "output", slugify(theme));

  console.log("\n" + "=".repeat(60));
  console.log("  AI Game Dev Agent — Godot Pipeline");
  console.log("=".repeat(60));
  console.log(`  Theme:  "${theme}"`);
  console.log(`  Output: ${outputDir}`);

  const godot = findGodot();
  if (godot) {
    console.log(`  Godot:  ${godot}`);
  } else {
    console.log("  Godot:  NOT FOUND (headless validation will be skipped)");
  }

  console.log("=".repeat(60));

  await mkdir(outputDir, { recursive: true });
  await mkdir(path.join(outputDir, "assets"), { recursive: true });

  const progress: Progress = {
    theme,
    outputDir,
    startedAt: new Date().toISOString(),
    stages: {},
    files: [],
    success: false,
  };

  const pipelineStart = Date.now();

  try {
    // ── Stage 1: Game Designer ──
    printBanner("Game Designer", 1);
    const design = await runWithRetry("designer", () => runDesigner(theme), progress);

    // Save design document
    const designPath = path.join(outputDir, "game_design.json");
    await writeFile(designPath, JSON.stringify(design, null, 2));
    console.log(`  Saved: game_design.json`);

    // ── Stage 2: Game Coder ──
    printBanner("Game Coder", 2);
    await runWithRetry("coder", () => runCoder(design, outputDir), progress);

    // Verify essential files
    const fileErrors = checkProjectFiles(outputDir);
    if (fileErrors.length > 0) {
      console.log(`  Warnings: ${fileErrors.join(", ")}`);
    }

    // ── Stage 3: Asset Generator ──
    printBanner("Asset Generator", 3);
    await runWithRetry("artist", () => runArtist(design, outputDir), progress);

    // ── Stage 4: Polisher ──
    printBanner("Polisher", 4);
    await runWithRetry("polisher", () => runPolisher(design, outputDir), progress);

    // ── Stage 5: QA ──
    printBanner("QA Validator", 5);
    const qaReport = await runWithRetry("qa", () => runQA(design, outputDir), progress);

    // Save QA report
    if (qaReport) {
      await writeFile(path.join(outputDir, "qa_report.md"), qaReport);
      console.log("  Saved: qa_report.md");
    }

    // ── Done ──
    progress.success = true;
  } catch (err: any) {
    console.error(`\nPipeline failed: ${err.message}`);
    progress.success = false;
  }

  // ── Final Summary ──
  progress.totalDuration_ms = Date.now() - pipelineStart;
  progress.files = await listProjectFiles(outputDir);
  await writeFile(
    path.join(outputDir, "progress.json"),
    JSON.stringify(progress, null, 2),
  );

  console.log("\n" + "=".repeat(60));
  console.log("  Pipeline Summary");
  console.log("=".repeat(60));

  for (const [name, stage] of Object.entries(progress.stages)) {
    const icon =
      stage.status === "completed" ? "[OK]" :
      stage.status === "failed" ? "[FAIL]" : "[??]";
    const time = stage.duration_ms
      ? ` (${(stage.duration_ms / 1000).toFixed(1)}s)`
      : "";
    console.log(`  ${icon} ${name}${time}`);
  }

  console.log(`\n  Files: ${progress.files.length}`);
  console.log(`  Time:  ${((progress.totalDuration_ms ?? 0) / 1000).toFixed(1)}s`);
  console.log(`  Output: ${outputDir}`);

  if (progress.success) {
    console.log(`\n  Game generated successfully!`);
    if (godot) {
      console.log(`  Run: ${godot} --path "${outputDir}"`);
    } else {
      console.log("  Open the project in Godot Editor to play.");
    }
  } else {
    console.log("\n  Pipeline completed with errors. Check progress.json for details.");
  }

  console.log("=".repeat(60) + "\n");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
