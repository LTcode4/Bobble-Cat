import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';

/**
 * Parse .env files with priority:
 * .env.local.{{env}} > .env.{{env}} > .env
 */
export function parseEnvFiles(environment: string): Record<string, string> {
  const variablesDir = resolve(process.cwd(), 'variables');

  // Define files in order of increasing priority (later files override earlier ones)
  const envFiles = ['.env', `.env.${environment}`, `.env.local.${environment}`];

  const result: Record<string, string> = {};

  for (const file of envFiles) {
    const filePath = resolve(variablesDir, file);

    if (!existsSync(filePath)) {
      continue;
    }

    const content = readFileSync(filePath, 'utf-8');
    const parsed = parseEnvContent(content);

    Object.assign(result, parsed);
  }

  return result;
}

/**
 * Parse .env file content into key-value pairs
 */
function parseEnvContent(content: string): Record<string, string> {
  const result: Record<string, string> = {};

  for (const line of content.split('\n')) {
    // Skip empty lines and comments
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    // Find the first = sign
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();

    // Remove surrounding quotes if present
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (key) {
      result[key] = value;
    }
  }

  return result;
}
