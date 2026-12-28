import { useState, useEffect } from "react";
import Editor from "@monaco-editor/react";
import api from "../services/api";
import { useSocket } from "../hooks/useSocket";
import Navbar from "../components/Navbar";
import DiffViewer from "../components/DiffViewer";

const LANGUAGES = [
  "javascript",
  "typescript",
  "python",
  "java",
  "cpp",
  "go",
  "rust",
  "php",
];

const SEVERITY_CONFIG = {
  critical: {
    color: "text-rose-400",
    bg: "bg-rose-500/10 border-rose-500/20 hover:border-rose-500/40 hover:bg-rose-500/15",
    dot: "bg-rose-400",
    shadow: "hover:shadow-[0_0_20px_-5px_rgba(244,63,94,0.3)]",
  },
  warning: {
    color: "text-amber-400",
    bg: "bg-amber-500/10 border-amber-500/20 hover:border-amber-500/40 hover:bg-amber-500/15",
    dot: "bg-amber-400",
    shadow: "hover:shadow-[0_0_20px_-5px_rgba(245,158,11,0.3)]",
  },
  suggestion: {
    color: "text-sky-400",
    bg: "bg-sky-500/10 border-sky-500/20 hover:border-sky-500/40 hover:bg-sky-500/15",
    dot: "bg-sky-400",
    shadow: "hover:shadow-[0_0_20px_-5px_rgba(14,165,233,0.3)]",
  },
};

const ScoreRing = ({ score }) => {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color = score >= 80 ? "#10b981" : score >= 60 ? "#f59e0b" : "#f43f5e";
  const glow =
    score >= 80
      ? "rgba(16,185,129,0.4)"
      : score >= 60
        ? "rgba(245,158,11,0.4)"
        : "rgba(244,63,94,0.4)";

  return (
    <div className="relative flex flex-col items-center justify-center">
      <svg width="110" height="110" className="-rotate-90">
        <circle
          cx="55"
          cy="55"
          r={radius}
          stroke="#1e293b"
          strokeWidth="8"
          fill="none"
        />
        <circle
          cx="55"
          cy="55"
          r={radius}
          stroke={color}
          strokeWidth="8"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{
            transition: "stroke-dashoffset 1.5s cubic-bezier(0.4, 0, 0.2, 1)",
            filter: `drop-shadow(0 0 10px ${glow})`,
          }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-3xl font-black text-white tracking-tighter drop-shadow-md">
          {score}
        </span>
      </div>
    </div>
  );
};

export const Dashboard = () => {
  const [code, setCode] = useState("// Type or paste your code snippet here\nfunction sum(a, b) {\n  return a + b;\n}");
  const [language, setLanguage] = useState("javascript");
  const [reviewId, setReviewId] = useState(null);
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Refactor & Diff state
  const [refactoring, setRefactoring] = useState(false);
  const [refactoredCode, setRefactoredCode] = useState(null);
  const [showDiffModal, setShowDiffModal] = useState(false);

  // GitHub PR modal
  const [showGitHubModal, setShowGitHubModal] = useState(false);
  const [prUrl, setPrUrl] = useState("");
  const [prLoading, setPrLoading] = useState(false);

  const socket = useSocket();

  useEffect(() => {
    if (!socket || !reviewId) return;
    socket.on(`review:${reviewId}`, (data) => {
      if (data.status === "failed") {
        setError(data.errorReason || "Code review failed after retries. Please try again.");
        setReview(null);
      } else {
        setReview(data);
        setError(null);
      }
      setLoading(false);
    });
    return () => socket.off(`review:${reviewId}`);
  }, [socket, reviewId]);

  const handleSubmit = async () => {
    if (!code.trim()) return;
    try {
      setLoading(true);
      setError(null);
      setReview(null);
      const { data } = await api.post(
        "/review/submit",
        {
          code,
          language,
          type: "manual",
        },
        {
          headers: {
            "Idempotency-Key": crypto.randomUUID(),
          },
        },
      );
      setReviewId(data.reviewId);
      if (data.cacheHit) {
        setReview({
          score: data.score,
          issues: data.issues || [],
          cacheHit: true,
        });
        setLoading(false);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to submit review");
      setLoading(false);
    }
  };

  const handleRefactor = async () => {
    if (!code || !review) return;
    try {
      setRefactoring(true);
      const { data } = await api.post("/review/refactor", {
        code,
        language,
        issues: review.issues,
      });
      setRefactoredCode(data.refactoredCode);
      setShowDiffModal(true);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to generate refactored code");
    } finally {
      setRefactoring(false);
    }
  };

  const handleGitHubPRSubmit = async (e) => {
    e.preventDefault();
    try {
      setPrLoading(true);
      setError(null);
      const { data } = await api.post("/github/pr", { prUrl });
      setReviewId(data.reviewId);
      setShowGitHubModal(false);
      setLoading(true);
      setPrUrl("");
    } catch (err) {
      alert(err.response?.data?.message || "Failed to submit GitHub PR");
    } finally {
      setPrLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col font-sans selection:bg-violet-500/30">
      <Navbar />

      {/* Ambient Background Glows */}
      <div className="fixed top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-[40%] -left-[20%] w-[70%] h-[70%] rounded-full bg-violet-900/20 blur-[120px]" />
        <div className="absolute -bottom-[40%] -right-[20%] w-[70%] h-[70%] rounded-full bg-indigo-900/20 blur-[120px]" />
      </div>

      {/* Main Content Area */}
      <div className="relative z-10 flex flex-col lg:flex-row flex-1 overflow-hidden p-4 gap-4 max-w-[1920px] mx-auto w-full">
        {/* Left — Editor Panel */}
        <div className="flex flex-col w-full lg:w-1/2 bg-slate-900/40 backdrop-blur-md rounded-2xl border border-white/10 overflow-hidden shadow-2xl flex-shrink-0">
          {/* Editor toolbar */}
          <div className="flex items-center justify-between px-5 py-3 border-b border-white/5 bg-slate-900/60">
            <div className="flex items-center gap-3">
              <div className="flex gap-1.5">
                <div className="w-3 h-3 rounded-full bg-rose-500/80" />
                <div className="w-3 h-3 rounded-full bg-amber-500/80" />
                <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
              </div>
              <div className="w-px h-4 bg-white/10 mx-1" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-slate-800/80 border border-white/10 text-slate-200 text-xs font-semibold rounded-lg px-3 py-1.5 focus:outline-none focus:border-violet-500 transition-all hover:bg-slate-800 cursor-pointer"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowGitHubModal(true)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold px-3 py-2 rounded-xl border border-white/10 transition-colors flex items-center gap-1.5"
              >
                🐙 GitHub PR
              </button>

              <button
                onClick={handleSubmit}
                disabled={loading || !code.trim()}
                className="flex items-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 border border-violet-500/50 shadow-lg text-white text-xs font-bold px-4 py-2 rounded-xl transition-all duration-300 disabled:cursor-not-allowed"
              >
                {loading ? "Reviewing..." : "⚡ Analyze Code"}
              </button>
            </div>
          </div>

          {/* Monaco Editor */}
          <div className="flex-1 relative bg-[#1e1e1e]">
            <Editor
              height="100%"
              language={language}
              value={code}
              onChange={(val) => setCode(val || "")}
              theme="vs-dark"
              options={{
                fontSize: 14,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                padding: { top: 20, bottom: 20 },
                lineNumbers: "on",
                renderLineHighlight: "all",
                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              }}
              className="absolute inset-0"
            />
          </div>
        </div>

        {/* Right — Results Panel */}
        <div className="flex flex-col w-full lg:w-1/2 overflow-y-auto custom-scrollbar rounded-2xl">
          {/* Empty state */}
          {!loading && !review && !error && (
            <div className="flex flex-col items-center justify-center h-full text-center px-8 bg-slate-900/20 backdrop-blur-sm rounded-2xl border border-white/5 border-dashed m-2">
              <div className="relative w-20 h-20 mb-6 group">
                <div className="absolute inset-0 bg-violet-500/20 rounded-2xl blur-xl group-hover:bg-violet-500/30 transition-colors duration-500" />
                <div className="relative w-full h-full bg-slate-800/80 backdrop-blur-md rounded-2xl border border-white/10 flex items-center justify-center transform transition-transform duration-500 group-hover:scale-105">
                  <svg
                    className="w-10 h-10 text-slate-400 group-hover:text-violet-400 transition-colors duration-500"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
                    />
                  </svg>
                </div>
              </div>
              <h3 className="text-xl font-bold text-white mb-2 tracking-tight">
                Ready for AI Analysis
              </h3>
              <p className="text-slate-400 max-w-sm text-xs">
                Paste your code or connect a GitHub PR to trigger instant AI code quality scoring, issue detection, and refactoring.
              </p>
            </div>
          )}

          {/* Loading state */}
          {loading && (
            <div className="flex flex-col items-center justify-center h-full text-center px-8 bg-slate-900/20 backdrop-blur-sm rounded-2xl border border-white/5 m-2">
              <div className="relative w-20 h-20 mb-6">
                <div className="absolute inset-0 border-4 border-violet-500/20 rounded-full" />
                <div className="absolute inset-0 border-4 border-violet-500 rounded-full border-t-transparent animate-spin" />
              </div>
              <h3 className="text-lg font-bold text-white mb-1 animate-pulse">
                Running CodeSense AI Engine...
              </h3>
              <p className="text-slate-400 text-xs">Evaluating security, performance, readability, and syntax bugs.</p>
            </div>
          )}

          {/* Error state */}
          {error && (
            <div className="p-4">
              <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 px-5 py-4 rounded-2xl text-xs backdrop-blur-md">
                <strong>Analysis Failed:</strong> {error}
              </div>
            </div>
          )}

          {/* Review results */}
          {review && (
            <div className="p-2 space-y-4">
              {/* Score Card */}
              <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl p-6 flex items-center justify-between gap-6 shadow-xl">
                <div className="flex items-center gap-6">
                  <ScoreRing score={review.score} />
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h2 className="text-white font-bold text-xl tracking-tight">
                        Code Quality Score
                      </h2>
                      {review.cacheHit && (
                        <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          Cached
                        </span>
                      )}
                    </div>
                    <p className="text-slate-400 text-xs">
                      {review.score >= 80
                        ? "Exceptional code quality! Clean and optimal."
                        : review.score >= 60
                          ? "Good structure, but room for performance tuning."
                          : "Needs immediate refactoring and issue fixes."}
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleRefactor}
                  disabled={refactoring}
                  className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white text-xs font-bold px-4 py-2.5 rounded-xl border border-emerald-400/30 shadow-lg transition-all flex items-center gap-1.5 flex-shrink-0"
                >
                  {refactoring ? "Refactoring..." : "⚡ Auto-Fix & Refactor Diff"}
                </button>
              </div>

              {/* Issues List */}
              {review.issues?.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-slate-400 font-semibold mb-4 text-xs uppercase tracking-widest pl-2">
                    Identified Issues ({review.issues.length})
                  </h3>
                  <div className="space-y-3">
                    {review.issues.map((issue, i) => {
                      const config =
                        SEVERITY_CONFIG[issue.severity] ||
                        SEVERITY_CONFIG.suggestion;
                      return (
                        <div
                          key={i}
                          className={`border rounded-2xl p-5 backdrop-blur-md transition-all duration-300 ${config.bg}`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 ${config.dot}`} />
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-black/20 border border-current ${config.color}`}>
                                  {issue.severity}
                                </span>
                                {issue.line && (
                                  <span className="text-slate-400 font-mono text-xs bg-slate-800 px-2 py-0.5 rounded">
                                    Ln {issue.line}
                                  </span>
                                )}
                              </div>
                              <p className="text-white text-sm font-semibold mb-1">
                                {issue.message}
                              </p>
                              {issue.explanation && (
                                <p className="text-slate-400 text-xs leading-relaxed mb-2">
                                  {issue.explanation}
                                </p>
                              )}
                              {issue.suggestion && (
                                <div className="bg-black/30 rounded-xl px-3 py-2 border border-white/5 text-xs text-slate-300">
                                  <strong className="text-violet-400">Fix: </strong>
                                  {issue.suggestion}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* GitHub PR Modal */}
      {showGitHubModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-white font-bold text-base">GitHub PR Review</h3>
              <button onClick={() => setShowGitHubModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleGitHubPRSubmit} className="space-y-4">
              <div>
                <label className="block text-slate-400 text-xs mb-1">Pull Request URL</label>
                <input
                  type="url"
                  placeholder="https://github.com/owner/repo/pull/42"
                  value={prUrl}
                  onChange={(e) => setPrUrl(e.target.value)}
                  required
                  className="w-full bg-slate-800 border border-white/10 text-white text-xs rounded-xl px-3 py-2.5 font-mono focus:outline-none focus:border-violet-500"
                />
              </div>

              <button
                type="submit"
                disabled={prLoading}
                className="w-full bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold py-2.5 rounded-xl transition-all disabled:opacity-50"
              >
                {prLoading ? "Fetching PR Diff..." : "Analyze GitHub PR"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Monaco Diff Modal */}
      {showDiffModal && refactoredCode && (
        <DiffViewer
          originalCode={code}
          modifiedCode={refactoredCode}
          language={language}
          onClose={() => setShowDiffModal(false)}
          onApply={(newCode) => setCode(newCode)}
        />
      )}
    </div>
  );
};

export default Dashboard;
