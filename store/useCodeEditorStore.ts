import { CodeEditorState } from "@/types";
import { LANGUAGE_CONFIG } from "@/app/(root)/_constants";
import { runJavaScript, runTypeScript } from "@/lib/runInBrowser";
import { create } from "zustand";
import { Monaco } from "@monaco-editor/react";

const getInitialState = () => {
    // if we're on the server, return default values
    if (typeof window === "undefined") {
        return {
            language: "javascript",
            fontSize: 16,
            theme: "vs-dark",
        };
    }

    // if we're on the client, return values from local starage bc localStorage is a browser API.
    const savedLanguage = localStorage.getItem("editor-language") || "javascript";
    const savedFontSize = localStorage.getItem("editor-font-size") || 16;
    const savedTheme = localStorage.getItem("editor-theme") || "vs-dark";

    return {
        language: savedLanguage,
        fontSize: Number(savedFontSize),
        theme: savedTheme,
    };
};

export const useCodeEditorStore = create<CodeEditorState>((set, get) => {
  const initialState = getInitialState();

  return {
    ...initialState,
    output: "",
    isRunning: false,
    error: null,
    editor: null,
    executionResult: null,

    getCode: () => get().editor?.getValue() || "",

    setEditor: (editor: Monaco) => {
      const savedCode = localStorage.getItem(`editor-code-${get().language}`);
      if (savedCode) editor.setValue(savedCode);

      set({ editor });
    },

    setTheme: (theme: string) => {
      localStorage.setItem("editor-theme", theme);
      set({ theme });
    },

    setFontSize: (fontSize: number) => {
      localStorage.setItem("editor-font-size", fontSize.toString());
      set({ fontSize });
    },

    setLanguage: (language: string) => {
      // Save current language code before switching
      const currentCode = get().editor?.getValue();
      if (currentCode) {
        localStorage.setItem(`editor-code-${get().language}`, currentCode);
      }

      localStorage.setItem("editor-language", language);

      set({
        language,
        output: "",
        error: null,
      });
    },

    runCode: async () => {
      const { language, getCode } = get();
      const code = getCode();

      if (!code) {
        set({ error: "Please enter some code to run" });
        return;
      }

      set({ isRunning: true, error: null, output: "" });

      try {
        // JavaScript / TypeScript run right in the browser (Web Worker), no server needed
        if (language === "javascript" || language === "typescript") {
          const result = language === "typescript" ? await runTypeScript(code) : await runJavaScript(code);
          const output = result.output.trim();
          set({
            output,
            error: result.error,
            executionResult: { code, output, error: result.error },
          });
          return;
        }

        // Other languages need a Piston server (the public emkc.org API is whitelist-only)
        const pistonUrl = process.env.NEXT_PUBLIC_PISTON_URL;
        if (!pistonUrl) {
          const error =
            "Only JavaScript and TypeScript can run in the browser. " +
            "To run other languages, set NEXT_PUBLIC_PISTON_URL to a self-hosted Piston API (e.g. http://localhost:2000/api/v2).";
          set({ error, executionResult: { code, output: "", error } });
          return;
        }

        const runtime = LANGUAGE_CONFIG[language].pistonRuntime;
        const response = await fetch(`${pistonUrl.replace(/\/$/, "")}/execute`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            language: runtime.language,
            version: runtime.version,
            files: [{ content: code }],
          }),
        });

        const data = await response.json();

        console.log("data back from piston:", data);

        // handle API-level errors
        if (data.message) {
          set({
            error: data.message,
            executionResult: { code, output: "", error: data.message },
          });
          return;
        }

        // handle compilation errors
        if (data.compile && data.compile.code !== 0) {
          const error = data.compile.stderr || data.compile.output;
          set({
            error,
            executionResult: { code, output: "", error },
          });
          return;
        }

        if (data.run && data.run.code !== 0) {
          const error = data.run.stderr || data.run.output;
          set({
            error,
            executionResult: { code, output: "", error },
          });
          return;
        }

        // if we get here, execution was successful
        const output = data.run.output;

        set({
          output: output.trim(),
          error: null,
          executionResult: { code, output: output.trim(), error: null },
        });
      } catch (error) {
        console.log("Error running code:", error);
        set({
          error: "Error running code",
          executionResult: { code, output: "", error: "Error running code" },
        });
      } finally {
        set({ isRunning: false });
      }
    },
  };
});

export const getExecutionResult = () => useCodeEditorStore.getState().executionResult;