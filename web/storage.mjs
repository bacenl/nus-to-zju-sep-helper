// Some browsers refuse to store anything, for example in a strict private window
// or when storage is full. The planner then keeps its data in memory and says so.
export const saving = { works: true };
for (const name of ["localStorage", "sessionStorage"]) {
  try {
    window[name].setItem("storage-check", "1");
    window[name].removeItem("storage-check");
  } catch {
    if (name === "localStorage") saving.works = false;
    const held = new Map();
    try {
      for (const key of Object.keys(window[name]))
        held.set(key, window[name].getItem(key));
    } catch {
      // Blocked completely, so there is nothing to read either.
    }
    Object.defineProperty(window, name, {
      configurable: true,
      value: {
        getItem: (key) => held.get(key) ?? null,
        setItem: (key, value) => void held.set(key, String(value)),
        removeItem: (key) => void held.delete(key),
      },
    });
  }
}
