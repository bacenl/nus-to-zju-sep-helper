// The one place that counts use. It has no web address of its own.
import { DurableObject } from "cloudflare:workers";
import { finish, newDay, nextDay, start } from "../limits.mjs";

export class Limits extends DurableObject {
  // One at a time, so two requests can't be counted as one.
  line = Promise.resolve();
  next(job) {
    const result = this.line.then(job);
    this.line = result.catch(() => {});
    return result;
  }
  // Clears the day's counts just after midnight in China.
  alarm() {
    return this.next(() => newDay(this.ctx.storage, Date.now()));
  }
  start(request, caps) {
    return this.next(async () => {
      const now = Date.now(),
        { storage } = this.ctx;
      const turn = await start(storage, request, caps, now);
      if (!(await storage.getAlarm()))
        await storage.setAlarm(nextDay(now) + 1000);
      return turn;
    });
  }
  finish(id, cost) {
    return this.next(() => finish(this.ctx.storage, id, cost));
  }
}
export default {
  fetch: () => new Response(null, { status: 404 }),
};
