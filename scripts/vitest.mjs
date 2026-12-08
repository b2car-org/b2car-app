#!/usr/bin/env node
/**
 * Lanza Vitest normalizando la letra de unidad en Windows.
 *
 * VS Code (y otras terminales) pueden abrir el workspace como `f:\...` en minúscula.
 * Vitest 5.1.x carga su runner desde esa ruta (`file:///f:/...`), pero los imports de
 * `vitest` dentro de los tests/setupFiles se resuelven desde el root de Vite, que siempre
 * usa mayúscula (`file:///F:/...`). Node cachea módulos ESM por URL, así que termina
 * habiendo dos instancias de `vitest` y `describe`/`beforeEach` fallan con
 * "Vitest failed to find the runner".
 *
 * En macOS/Linux este wrapper es transparente.
 */
import path from "node:path";
import { pathToFileURL } from "node:url";

const normalizeDrive = (p) =>
  process.platform === "win32" ? p.replace(/^[a-z]:/, (drive) => drive.toUpperCase()) : p;

const cwd = normalizeDrive(process.cwd());
process.chdir(cwd);

await import(pathToFileURL(path.join(cwd, "node_modules", "vitest", "vitest.mjs")).href);
