import { apiPost } from '../lib/api';

export interface ExecutionResult {
    stdout: string;
    stderr: string;
}

export const executePythonCode = async (code: string): Promise<ExecutionResult> => {
    const result = await apiPost<any>('https://emkc.org/api/v2/piston/execute', {
        language: 'python3',
        version: '*',
        files: [
            {
                name: 'main.py',
                content: code,
            },
        ],
    });

    if (!result.ok) {
        const errorMsg = (result as { ok: false; error: string }).error;
        console.error('Piston API request failed:', errorMsg);
        throw new Error(errorMsg);
    }

    const data = result.data;
    if (data.run) {
        return {
            stdout: data.run.stdout || '',
            stderr: data.run.stderr || '',
        };
    } else {
        throw new Error(data.message || 'Unknown error during code execution.');
    }
};

const createTestWrapperScript = (functionCode: string, argsJson: string, functionName: string): string => {
    const escapedArgsJson = argsJson.replace(/\\/g, '\\\\').replace(/"""/g, '\\"\\"\\"');

    return `
import json
import sys
import traceback

# --- User's function code ---
${functionCode}
# ----------------------------

def main():
    try:
        args_json_str = """${escapedArgsJson}"""
        args_data = json.loads(args_json_str)
        
        args = args_data.get("args", [])
        kwargs = args_data.get("kwargs", {})

        # The function should be in the global scope now
        func = globals().get('${functionName}')
        
        if not callable(func):
            raise NameError(f"Function '${functionName}' not found or is not callable in the provided code.")

        result = func(*args, **kwargs)

        if result is not None:
            # Try to pretty-print if it's JSON-like, otherwise just print
            try:
                print(json.dumps(result, indent=2))
            except TypeError:
                print(result)

    except Exception:
        # Print the full traceback to stderr for debugging
        traceback.print_exc(file=sys.stderr)

if __name__ == "__main__":
    main()
`;
};


export const executePythonToolTest = async (functionCode: string, functionName: string, argsJson: string): Promise<ExecutionResult> => {
    // Basic validation of function name
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(functionName)) {
        return { stdout: '', stderr: 'Invalid function name.' };
    }

    try {
        JSON.parse(argsJson);
    } catch (e) {
        return { stdout: '', stderr: `Invalid JSON for arguments: ${e instanceof Error ? e.message : 'Unknown JSON error'}` };
    }
    
    const testScript = createTestWrapperScript(functionCode, argsJson, functionName);
    return await executePythonCode(testScript);
};