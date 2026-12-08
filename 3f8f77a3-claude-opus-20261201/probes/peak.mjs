// Wrap scale.mjs, sampling peak heap.
let peak = 0
const t = setInterval(() => { const h = process.memoryUsage().heapUsed; if (h > peak) peak = h }, 50)
t.unref()
process.on("exit", () => console.log("peak heap MB", (peak / 1e6).toFixed(0)))
await import("./scale.mjs")
