// Keeps Ask AI's use inside the settings. It never keeps a question. Every request first
// sets aside the most it could use, and swaps that for the real use once the answer has
// come. So many requests at once count correctly.
// `storage` is a Durable Object's, and a Map with the same four methods in tests.

const zone = 8 * 3600e3; // Days begin at midnight in China and Singapore.
export const dayOf = (now) => new Date(now + zone).toISOString().slice(0, 10);

// A browser's number is kept for one day, scrambled with a secret that changes daily.
async function scramble(salt, text) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(salt + text),
  );
  return [...new Uint8Array(bytes).slice(0, 12)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const nextDay = (now) =>
  (Math.floor((now + zone) / 86400e3) + 1) * 86400e3 - zone;

// Begins a new day. Yesterday's counts go, and with them every trace of who asked.
// Only the month's total carries on. The counter also runs this by itself at
// midnight, so nothing waits for the next question.
export async function newDay(storage, now) {
  const today = dayOf(now),
    month = today.slice(0, 7);
  let total = await storage.get("total");
  if (total?.day !== today) {
    const spentThisMonth = total?.month === month ? total.monthSpent : 0;
    await storage.deleteAll();
    total = {
      day: today,
      month,
      spent: 0,
      monthSpent: spentThisMonth,
      salt: crypto.randomUUID(),
    };
    await storage.put({ total });
  }
  return total;
}

export async function start(storage, { device, hold }, caps, now) {
  const total = await newDay(storage, now);
  if (total.spent + hold > caps.day) return { error: "day_limit" };
  if (total.monthSpent + hold > caps.month) return { error: "month_limit" };
  const user = await scramble(total.salt, device);
  const deviceKey = "device:" + user;
  const mine = (await storage.get(deviceKey)) || { asked: 0, recent: [] };
  const recent = mine.recent.filter((t) => t > now - 60e3);
  if (recent.length >= caps.perMinute) return { error: "slow_down" };
  // A campus shares one network address, so counting addresses would not help.
  if (mine.asked >= caps.perDevice) return { error: "student_limit" };
  const id = crypto.randomUUID();
  total.spent += hold;
  total.monthSpent += hold;
  await storage.put({
    total,
    [deviceKey]: { asked: mine.asked + 1, recent: [...recent, now] },
    ["hold:" + id]: { hold },
  });
  return { id, user };
}

// Without this call the full amount stays counted, which errs on the safe side.
export async function finish(storage, id, cost) {
  const held = await storage.get("hold:" + id);
  if (!held) return;
  const total = await storage.get("total");
  const back = held.hold - cost;
  total.spent -= back;
  total.monthSpent -= back;
  await storage.put({ total });
  await storage.delete("hold:" + id);
}
