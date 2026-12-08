import { execFileSync } from "node:child_process";
import { log } from "node:console";
import { copyFile, mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const variant = process.argv[2];
if (variant !== "preview" && variant !== "connected") {
  throw new Error("Expected preview or connected");
}

// The official CLI uses its working directory for both input and output.
// A fresh package directory keeps simultaneous builds independent.
const project = import.meta.dirname;
const staging = await mkdtemp(join(project, "node_modules", ".banglog-ait-"));
try {
  for (const name of ["package.json", "apps-in-toss.config.ts"]) {
    await copyFile(join(project, name), join(staging, name));
  }
  await build({
    root: project,
    mode: variant === "preview" ? "toss" : "toss-connected",
    build: { outDir: join(staging, "dist") },
  });

  const sdk = dirname(
    fileURLToPath(
      import.meta.resolve("@apps-in-toss/web-framework/package.json"),
    ),
  );
  execFileSync(process.execPath, [join(sdk, "bin", "ait.js"), "build"], {
    cwd: staging,
    env: { ...process.env, BANGLOG_TOSS_VARIANT: variant },
    stdio: "inherit",
  });
  const output = resolve(project, "../../output/toss", variant);
  await mkdir(output, { recursive: true });
  const artifact = "banglog-plus.ait";
  await rename(join(staging, artifact), join(output, artifact));
  log(join(output, artifact));
} finally {
  await rm(staging, { recursive: true, force: true });
}
