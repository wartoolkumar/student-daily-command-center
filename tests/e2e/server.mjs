import { rmSync } from "node:fs";

for (const end of ["", "-wal", "-shm"]) rmSync(`test-results/e2e.db${end}`, { force: true });
await import("../../scripts/start.mjs");
