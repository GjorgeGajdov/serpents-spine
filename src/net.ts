import { LOAD_RETRY_MS, LOAD_TRIES } from "./constants";

/**
 * Run a download (`task`) and, if it fails, try it again a little later: a connection that drops for a moment, or a
 * server that answers badly once, should not stop the game. The wait grows with each try. After `tries` attempts in all, the
 * last error is thrown.
 */
export async function retrying<T>(
  task: () => Promise<T>,
  tries = LOAD_TRIES,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= tries) throw error;
      await new Promise((done) => setTimeout(done, LOAD_RETRY_MS * attempt));
    }
  }
}
