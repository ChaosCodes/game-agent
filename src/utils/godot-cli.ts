import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";

const GODOT_PATH = process.env.GODOT_PATH || "godot";

export function findGodot(): string | null {
  const candidates = [
    GODOT_PATH,
    "/usr/local/bin/godot",
    "/usr/bin/godot",
    "/Applications/Godot.app/Contents/MacOS/Godot",
    "godot4",
    "/usr/local/bin/godot4",
  ];

  for (const p of candidates) {
    try {
      execSync(`"${p}" --version`, { stdio: "pipe", timeout: 5000 });
      return p;
    } catch {
      continue;
    }
  }

  return null;
}

export function validateProject(
  projectDir: string,
  godotPath?: string,
): { success: boolean; output: string } {
  const godot = godotPath ?? findGodot();
  if (!godot) {
    return { success: false, output: "Godot not found — skipping headless validation" };
  }

  try {
    const output = execSync(
      `"${godot}" --headless --editor --quit --path "${projectDir}" 2>&1`,
      { timeout: 30000, encoding: "utf-8" },
    );
    return { success: true, output };
  } catch (err: any) {
    return {
      success: false,
      output: err.stdout || err.stderr || err.message,
    };
  }
}

export function checkProjectFiles(projectDir: string): string[] {
  const errors: string[] = [];

  if (!existsSync(path.join(projectDir, "project.godot"))) {
    errors.push("Missing project.godot");
  }

  if (!existsSync(path.join(projectDir, "main.tscn"))) {
    errors.push("Missing main.tscn");
  }

  return errors;
}

export async function listProjectFiles(projectDir: string): Promise<string[]> {
  const files: string[] = [];

  async function walk(dir: string) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== ".godot" && entry.name !== ".import") {
          await walk(full);
        }
      } else {
        files.push(path.relative(projectDir, full));
      }
    }
  }

  await walk(projectDir);
  return files.sort();
}
