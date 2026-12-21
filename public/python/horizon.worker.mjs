/*
 * The Lab's one line of Python (milweb.com.br, floor 04): a dedicated worker that holds a
 * MicroPython interpreter and one fixed function in it. The page sends a mass, a whole number
 * it has already checked; the function checks it again in Python, multiplies, and its return
 * value goes back. Nothing a visitor types is ever run as code, and nothing leaves the browser.
 *
 *   page -> worker   { type: "run", id, mass }
 *   worker -> page   { type: "ready", ms }                    the interpreter is up
 *                    { type: "failed" }                       it could not be started
 *                    { type: "result", id, mass, radius }     what Python returned, in km
 *                    { type: "error", id, reason }            "value": Python refused the number
 */
import { loadMicroPython } from "./micropython-1.29.0-6/micropython.mjs";

/** The whole program. The radius of the horizon of a black hole that does not turn: 2.95 km for each mass of the Sun. */
const PROGRAM = `
def calcular_raio(massa):
    if type(massa) is not int or not 5 <= massa <= 30:
        raise ValueError("massa")
    raio_km = 2.95 * massa
    return raio_km
`;

const started = performance.now();
let compute = null;

const ready = loadMicroPython({
  url: new URL("./micropython-1.29.0-6/micropython.wasm", import.meta.url).href,
  stdout: () => {},
  stderr: () => {},
}).then(
  (python) => {
    python.runPython(PROGRAM);
    compute = python.globals.get("calcular_raio");
    if (typeof compute !== "function") throw new Error("no function");
    postMessage({ type: "ready", ms: performance.now() - started });
  },
  () => {
    postMessage({ type: "failed" });
  },
).catch(() => {
  compute = null;
  postMessage({ type: "failed" });
});

addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "run") return;
  const { id, mass } = data;
  void ready.then(() => {
    // Not started: the page has been told, and asks again when it tries again.
    if (!compute) return;
    // A whole number and nothing else is handed to Python, as an argument.
    if (typeof mass !== "number" || !Number.isInteger(mass)) {
      postMessage({ type: "error", id, reason: "value" });
      return;
    }
    try {
      const radius = compute(mass);
      if (typeof radius !== "number" || !Number.isFinite(radius)) throw new Error("not a number");
      postMessage({ type: "result", id, mass, radius });
    } catch (error) {
      postMessage({ type: "error", id, reason: error && error.type === "ValueError" ? "value" : "runtime" });
    }
  });
});
