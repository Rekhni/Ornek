export type BrowserRunResult = { output: string; error: string | null };

const TIMEOUT_MS = 5000;

// Runs inside the worker. Captures console output and supports top-level `await`.
const WORKER_SOURCE = `
const format = (value) => {
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.stack || value.message;
  try {
    const compact = JSON.stringify(value);
    if (compact === undefined) return String(value);
    return compact.length <= 72 ? compact : JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

const lines = [];
for (const method of ["log", "info", "warn", "error", "debug"]) {
  console[method] = (...args) => lines.push(args.map(format).join(" "));
}

self.onmessage = async (event) => {
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    await new AsyncFunction(event.data)();
    self.postMessage({ output: lines.join("\\n"), error: null });
  } catch (err) {
    self.postMessage({ output: lines.join("\\n"), error: format(err) });
  }
};
`;

export async function runJavaScript(code: string): Promise<BrowserRunResult> {
  const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
  const worker = new Worker(url);

  try {
    return await new Promise<BrowserRunResult>((resolve) => {
      const timer = setTimeout(() => {
        resolve({ output: "", error: `Execution timed out after ${TIMEOUT_MS / 1000}s` });
      }, TIMEOUT_MS);

      worker.onmessage = (event: MessageEvent<BrowserRunResult>) => {
        clearTimeout(timer);
        resolve(event.data);
      };
      worker.onerror = (event) => {
        clearTimeout(timer);
        resolve({ output: "", error: event.message || "Execution failed" });
      };

      worker.postMessage(code);
    });
  } finally {
    worker.terminate();
    URL.revokeObjectURL(url);
  }
}

export async function runTypeScript(code: string): Promise<BrowserRunResult> {
  let javascript: string;
  try {
    // loaded on demand so it doesn't weigh down the initial bundle
    const { transform } = await import("sucrase");
    javascript = transform(code, { transforms: ["typescript"] }).code;
  } catch (err) {
    return { output: "", error: err instanceof Error ? err.message : String(err) };
  }
  return runJavaScript(javascript);
}
