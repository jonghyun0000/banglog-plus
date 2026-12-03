import type { Config } from "../config.js";
import type { Operations } from "../operations.js";
import type { Repository } from "../repositories/types.js";

// Both US endpoints draw from the same distributed lease pool and daily ledger.
export async function withUsAiBudget<T>(
  config: Config,
  repo: Pick<Repository, "reserve">,
  ops: Pick<Operations, "rate" | "lease" | "release">,
  rateKey: string,
  tokens: number,
  signal: AbortSignal,
  work: () => Promise<T>,
): Promise<T> {
  signal.throwIfAborted();
  await ops.rate(rateKey, 12, 3600000);
  const lease = await ops.lease(config.MAX_CONCURRENT);
  try {
    signal.throwIfAborted();
    const usd = config.DAILY_BUDGET_USD
      ? (tokens *
          Math.max(
            Number(config.INPUT_USD_PER_MILLION),
            Number(config.OUTPUT_USD_PER_MILLION),
          )) /
        1e6
      : null;
    await repo.reserve(tokens, usd, {
      calls: config.MAX_DAILY_CALLS,
      tokens: config.MAX_DAILY_TOKENS,
      usd: config.DAILY_BUDGET_USD ? Number(config.DAILY_BUDGET_USD) : null,
    });
    signal.throwIfAborted();
    return await work();
  } finally {
    // The lease expires independently if a transient database error prevents release.
    await ops.release(lease).catch(() => {});
  }
}
