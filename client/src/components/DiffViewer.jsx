import { DiffEditor } from "@monaco-editor/react";
import { useState } from "react";

export const DiffViewer = ({
  originalCode,
  modifiedCode,
  language = "javascript",
  onClose,
  onApply,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(modifiedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([modifiedCode], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `refactored_code.${language === "javascript" ? "js" : language === "python" ? "py" : "txt"}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="w-full max-w-6xl h-[85vh] bg-slate-900 border border-white/10 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header toolbar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-rose-500" />
            <div className="w-3 h-3 rounded-full bg-amber-500" />
            <div className="w-3 h-3 rounded-full bg-emerald-500" />
            <span className="text-white font-bold text-base ml-2">
              ⚡ AI Refactored Code Comparison
            </span>
            <span className="bg-violet-500/20 text-violet-300 text-xs px-2.5 py-0.5 rounded-full border border-violet-500/30 uppercase font-mono">
              {language}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleCopy}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-lg border border-white/10 transition-colors"
            >
              {copied ? "✓ Copied!" : "📋 Copy Refactored Code"}
            </button>
            <button
              onClick={handleDownload}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-lg border border-white/10 transition-colors"
            >
              ⬇ Download
            </button>

            {onApply && (
              <button
                onClick={() => {
                  onApply(modifiedCode);
                  onClose();
                }}
                className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold px-4 py-1.5 rounded-lg border border-emerald-400/30 shadow-lg transition-all"
              >
                ✨ Apply to Editor
              </button>
            )}

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1 text-lg transition-colors"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Diff Headers */}
        <div className="grid grid-cols-2 bg-slate-950 px-6 py-2 text-xs font-mono text-slate-400 border-b border-white/5">
          <div>Original Code (With Identified Issues)</div>
          <div className="text-emerald-400 font-semibold">
            AI Refactored Code (Production Ready)
          </div>
        </div>

        {/* Monaco Diff Editor */}
        <div className="flex-1 relative bg-[#1e1e1e]">
          <DiffEditor
            height="100%"
            language={language}
            original={originalCode}
            modified={modifiedCode}
            theme="vs-dark"
            options={{
              readOnly: true,
              renderSideBySide: true,
              fontSize: 13,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default DiffViewer;
