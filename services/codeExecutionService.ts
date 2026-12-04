/**
 * Python execution in the browser via Pyodide, running in a Web Worker
 * (services/pythonWorker.ts). Replaces the public Piston API, which became
 * whitelist-only in Feb 2025.
 *
 * The core runtime is self-hosted at /pyodide/ (see vite.config.ts). Third-party packages
 * are fetched on first import from the Pyodide CDN, overridable with
 * VITE_PYODIDE_PACKAGE_BASE_URL if you mirror them yourself.
 */

export interface ExecutionResult {
    stdout: string;
    stderr: string;
}

const PYODIDE_VERSION = '314.0.8';
const INDEX_URL = new URL('/pyodide/', globalThis.location?.origin ?? 'http://localhost').toString();
const PACKAGE_BASE_URL: string =
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_PYODIDE_PACKAGE_BASE_URL ||
    `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

/** First run includes downloading and booting the ~13 MB runtime, so it gets longer. */
const FIRST_RUN_TIMEOUT_MS = 90_000;
const RUN_TIMEOUT_MS = 30_000;

let worker: Worker | null = null;
let warm = false;
let nextId = 1;
// One run at a time: Pyodide is single-threaded and runs share stdout capture.
let queue: Promise<unknown> = Promise.resolve();

const getWorker = (): Worker => {
    if (!worker) {
        worker = new Worker(new URL('./pythonWorker.ts', import.meta.url), { type: 'module' });
        warm = false;
    }
    return worker;
};

const killWorker = () => {
    worker?.terminate();
    worker = null;
    warm = false;
};

const runInWorker = (code: string, globals?: Record<string, string>): Promise<ExecutionResult> => {
    const id = nextId++;
    const w = getWorker();
    const timeoutMs = warm ? RUN_TIMEOUT_MS : FIRST_RUN_TIMEOUT_MS;

    return new Promise<ExecutionResult>((resolve) => {
        const cleanup = () => {
            clearTimeout(timer);
            w.removeEventListener('message', onMessage);
            w.removeEventListener('error', onError);
        };
        const onMessage = (e: MessageEvent<{ id: number } & ExecutionResult>) => {
            if (e.data?.id !== id) return;
            cleanup();
            warm = true;
            resolve({ stdout: e.data.stdout, stderr: e.data.stderr });
        };
        const onError = (e: ErrorEvent) => {
            cleanup();
            killWorker();
            resolve({ stdout: '', stderr: `Python runtime failed to start: ${e.message || 'unknown error'}` });
        };
        const timer = setTimeout(() => {
            cleanup();
            // The only reliable way to stop an infinite loop in WebAssembly is to kill the worker.
            const wasWarm = warm;
            killWorker();
            resolve({
                stdout: '',
                stderr: wasWarm
                    ? `Execution stopped after ${RUN_TIMEOUT_MS / 1000}s (time limit). Check for infinite loops.`
                    : `Timed out after ${FIRST_RUN_TIMEOUT_MS / 1000}s while starting Python. Check your connection and try again.`,
            });
        }, timeoutMs);

        w.addEventListener('message', onMessage);
        w.addEventListener('error', onError);
        w.postMessage({ id, code, globals, indexURL: INDEX_URL, packageBaseUrl: PACKAGE_BASE_URL });
    });
};

export const executePythonCode = (code: string, globals?: Record<string, string>): Promise<ExecutionResult> => {
    const run = queue.then(() => runInWorker(code, globals));
    queue = run.catch(() => undefined);
    return run;
};

// Arguments arrive as a Python global holding JSON, so user input is never spliced into source code.
const createTestWrapperScript = (functionCode: string, functionName: string): string => `
import json, sys, traceback

${functionCode}

def __nexus_main():
    args_data = json.loads(__nexus_args_json)
    func = globals().get(${JSON.stringify(functionName)})
    if not callable(func):
        raise NameError("Function '${functionName}' not found or is not callable in the provided code.")
    result = func(*args_data.get("args", []), **args_data.get("kwargs", {}))
    if result is not None:
        try:
            print(json.dumps(result, indent=2))
        except TypeError:
            print(result)

try:
    __nexus_main()
except Exception:
    traceback.print_exc(file=sys.stderr)
`;

export const executePythonToolTest = async (functionCode: string, functionName: string, argsJson: string): Promise<ExecutionResult> => {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(functionName)) {
        return { stdout: '', stderr: 'Invalid function name.' };
    }
    try {
        JSON.parse(argsJson);
    } catch (e) {
        return { stdout: '', stderr: `Invalid JSON for arguments: ${e instanceof Error ? e.message : 'Unknown JSON error'}` };
    }
    return executePythonCode(createTestWrapperScript(functionCode, functionName), { __nexus_args_json: argsJson });
};
