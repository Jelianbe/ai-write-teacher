import * as fs from "fs";
import * as path from "path";

export const PROJECT_ROOT = "D:\\teacher\\yuesheng-android";
export const SRC_DIR = path.join(PROJECT_ROOT, "src");

/**
 * Collect all .ts/.tsx files under src/ recursively.
 */
export function collectSrcFiles(): string[] {
  const files: string[] = [];
  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        files.push(full);
      }
    }
  }
  walk(SRC_DIR);
  return files;
}

/**
 * Extract local import paths from a file.
 * Returns resolved absolute paths.
 */
export function extractLocalImports(filePath: string): string[] {
  const content = fs.readFileSync(filePath, "utf-8");
  const regex = /import\s+(?:{[^}]*}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"]/g;
  const imports: string[] = [];
  let match;
  while ((match = regex.exec(content)) !== null) {
    const importPath = match[1];
    if (importPath.startsWith(".") || importPath.startsWith("@/")) {
      let resolved: string;
      if (importPath.startsWith("@/")) {
        resolved = path.resolve(SRC_DIR, importPath.slice(2));
      } else {
        resolved = path.resolve(path.dirname(filePath), importPath);
      }
      const exts = [".ts", ".tsx", "/index.ts", "/index.tsx"];
      let found = false;
      for (const ext of exts) {
        const attempt = resolved + ext;
        if (fs.existsSync(attempt) && fs.statSync(attempt).isFile()) {
          imports.push(path.normalize(attempt));
          found = true;
          break;
        }
      }
      if (!found) {
        // File not found — still record the attempted path for graph purposes
        imports.push(path.normalize(resolved));
      }
    }
  }
  return imports;
}
