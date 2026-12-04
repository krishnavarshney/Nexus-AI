/// <reference lib="webworker" />
/**
 * Runs Python in a dedicated Web Worker using Pyodide (CPython compiled to WebAssembly).
 * Code executes in the user's browser: no server, no network round-trip, and it can't
 * reach your backend's secrets. A runaway script only blocks this worker, which the main
 * thread terminates on timeout.
 */

interface RunRequest {
    id: number;
    code: string;
    /** String values exposed to the script as Python globals (e.g. JSON arguments). */
    globals?: Record<string, string>;
    indexURL: string;
    packageBaseUrl: string;
}

type PyodideLike = {
    loadPackagesFromImports: (code: string, options?: { messageCallback?: (msg: string) => void; errorCallback?: (msg: string) => void }) => Promise<unknown>;
    runPythonAsync: (code: string, options?: { globals?: unknown }) => Promise<unknown>;
    setStdout: (options: { write: (buf: Uint8Array) => number }) => void;
    setStderr: (options: { write: (buf: Uint8Array) => number }) => void;
    setStdin: (options: { error: boolean }) => void;
    runPython: (code: string, options?: { globals?: unknown }) => unknown;
    globals: { get: (name: string) => (...args: unknown[]) => { set: (k: string, v: unknown) => void; destroy?: () => void } };
};

let pyodidePromise: Promise<PyodideLike> | null = null;
let stdout: string[] = [];
let stderr: string[] = [];
const outDecoder = new TextDecoder();
const errDecoder = new TextDecoder();

// input() can't work without a terminal; explain instead of Pyodide's bare "OSError: [Errno 29]".
const INPUT_SHIM = `def input(prompt=""):
    raise RuntimeError("input() isn't available: this code runs in your browser with no terminal. Put the value directly in the code instead.")
`;

/** Drop Pyodide's own frames so the traceback shows only the user's code. */
const cleanTraceback = (message: string): string => {
    const lines = message.split('\n');
    const firstUserFrame = lines.findIndex(l => l.includes('File "<exec>"'));
    if (firstUserFrame === -1) return message.trim();
    const header = lines[0].startsWith('Traceback') ? [lines[0]] : [];
    return [...header, ...lines.slice(firstUserFrame)].join('\n').trim();
};

const getPyodide = (indexURL: string, packageBaseUrl: string): Promise<PyodideLike> => {
    if (!pyodidePromise) {
        pyodidePromise = (async () => {
            const mod = await import(/* @vite-ignore */ `${indexURL}pyodide.mjs`);
            const py = (await mod.loadPyodide({ indexURL, packageBaseUrl })) as PyodideLike;
            // Unbuffered capture: line-batched mode held partial lines (e.g. a print without a
            // newline) and flushed them into the *next* run's output.
            py.setStdout({ write: (buf) => { stdout.push(outDecoder.decode(buf, { stream: true })); return buf.length; } });
            py.setStderr({ write: (buf) => { stderr.push(errDecoder.decode(buf, { stream: true })); return buf.length; } });
            // input() would otherwise hang or throw an obscure error.
            py.setStdin({ error: true });
            return py;
        })();
        pyodidePromise.catch(() => { pyodidePromise = null; });
    }
    return pyodidePromise;
};

self.onmessage = async (event: MessageEvent<RunRequest>) => {
    const { id, code, globals, indexURL, packageBaseUrl } = event.data;
    stdout = [];
    stderr = [];
    try {
        const py = await getPyodide(indexURL, packageBaseUrl);

        // Fetch imported third-party packages (numpy, pandas, ...) on demand.
        let packageError = '';
        await py.loadPackagesFromImports(code, { errorCallback: (msg) => { packageError += `${msg}\n`; } })
            .catch((err: unknown) => { packageError += `${err instanceof Error ? err.message : String(err)}\n`; });
        if (packageError) {
            stderr.push(`Could not load a required package. Packages like numpy and pandas download from the Pyodide CDN on first use, so this needs network access to it.\n${packageError.trim()}\n`);
        }

        // Fresh namespace per run so one snippet can't leak state into the next.
        const ns = py.globals.get('dict')();
        py.runPython(INPUT_SHIM, { globals: ns });
        for (const [k, v] of Object.entries(globals || {})) ns.set(k, v);
        try {
            const result = await py.runPythonAsync(code, { globals: ns });
            // Mirror notebook behaviour: show the value of a trailing expression.
            if (result !== undefined && result !== null && stdout.length === 0) {
                stdout.push(String(result));
            }
        } finally {
            ns.destroy?.();
        }
        self.postMessage({ id, stdout: stdout.join(''), stderr: stderr.join('').trim() });
    } catch (err) {
        const message = cleanTraceback(err instanceof Error ? err.message : String(err));
        self.postMessage({ id, stdout: stdout.join(''), stderr: [stderr.join('').trim(), message].filter(Boolean).join('\n') });
    }
};
