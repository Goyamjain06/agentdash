import { mergeConfig } from "vitest/config";
import base from "../../vitest.config.mts";

/** Kept apart from "npm test", because this one uses the real model. */
const config = mergeConfig(base, {});
config.test = { include: ["evals/refunds/run.ts"], testTimeout: 1_800_000, hookTimeout: 60_000 };
export default config;
