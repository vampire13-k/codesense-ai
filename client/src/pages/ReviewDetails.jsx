import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../services/api";
import Navbar from "../components/Navbar";
import DiffViewer from "../components/DiffViewer";

const SEVERITY_CONFIG = {
  critical: {
    color: "text-rose-400",
    bg: "bg-rose-500/10 border-rose-500/20",
    dot: "bg-rose-400",
  },
  warning: {
    color: "text-amber-400",
    bg: "bg-amber-500/10 border-amber-500/20",
    dot: "bg-amber-400",
  },
  suggestion: {
    color: "text-sky-400",
    bg: "bg-sky-500/10 border-sky-500/20",
    dot: "bg-sky-400",
  },
};

export const ReviewDetails = () => {
  const { reviewId } = useParams();
  const navigate = useNavigate();
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refactoring, setRefactoring] = useState(false);
  const [refactoredCode, setRefactoredCode] = useState(null);
  const [showDiff, setShowDiff] = useState(false);

  useEffect(() => {
    const fetchReview = async () => {
      try {
        setLoading(true);
        setError(null);
        const { data } = await api.get(`/review/${reviewId}`);
        setReview(data.review);
      } catch (err) {
        setError(err.response?.data?.message || "Failed to load review details");
      } finally {
        setLoading(false);
      }
    };
    fetchReview();
  }, [reviewId]);

  const handleRefactor = async () => {
    if (!review) return;
    try {
      setRefactoring(true);
      const { data } = await api.post("/review/refactor", {
        code: review.code,
        language: review.language,
        issues: review.issues,
      });
      setRefactoredCode(data.refactoredCode);
      setShowDiff(true);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to generate refactored code");
    } finally {
      setRefactoring(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col font-sans">
        <Navbar />
        <div className="flex-1 flex items-center justify-center text-slate-400 gap-3">
          <div className="w-6 h-6 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
          Loading Review...
        </div>
      </div>
    );
  }

  if (error || !review) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col font-sans">
        <Navbar />
        <div className="max-w-3xl mx-auto px-6 py-12 text-center">
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 p-6 rounded-2xl mb-6">
            {error || "Review not found"}
          </div>
          <button
            onClick={() => navigate("/stats")}
            className="bg-slate-800 hover:bg-slate-700 text-white px-5 py-2 rounded-xl text-sm font-semibold"
          >
            ← Back to Growth Stats
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col font-sans">
      <Navbar />

      <div className="max-w-5xl mx-auto w-full px-6 py-8 flex-1 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <button
              onClick={() => navigate("/stats")}
              className="text-slate-400 hover:text-white text-xs font-semibold flex items-center gap-1.5 mb-2 transition-colors"
            >
              ← Back to Growth Stats
            </button>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-3">
              Review Breakdown
              <span className="text-xs px-3 py-1 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-300 font-mono uppercase">
                {review.language}
              </span>
            </h1>
          </div>

          <button
            onClick={handleRefactor}
            disabled={refactoring}
            className="bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-xl border border-violet-400/30 shadow-lg shadow-violet-900/30 transition-all flex items-center gap-2"
          >
            {refactoring ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Refactoring Code...
              </>
            ) : (
              <>
                ⚡ Auto-Fix & Refactor Diff
              </>
            )}
          </button>
        </div>

        {/* Score & Summary Banner */}
        <div className="bg-slate-900/80 border border-white/10 rounded-2xl p-6 flex items-center gap-8 shadow-xl backdrop-blur-xl">
          <div className="relative flex items-center justify-center w-24 h-24 rounded-2xl bg-slate-800 border border-white/10 shadow-inner">
            <span
              className={`text-3xl font-black ${
                review.score >= 80
                  ? "text-emerald-400"
                  : review.score >= 60
                    ? "text-amber-400"
                    : "text-rose-400"
              }`}
            >
              {review.score ?? 0}
            </span>
            <span className="text-[10px] text-slate-400 font-semibold absolute bottom-2">
              SCORE / 100
            </span>
          </div>

          <div className="flex-1">
            <h2 className="text-white font-bold text-lg mb-1">
              Code Quality Status:{" "}
              <span className="text-violet-400">
                {review.score >= 80 ? "Clean & Optimized" : review.score >= 60 ? "Requires Tuning" : "Needs Refactoring"}
              </span>
            </h2>
            <p className="text-slate-400 text-sm mb-3">
              Submitted on {new Date(review.createdAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span className="bg-slate-800 border border-white/5 px-3 py-1 rounded-lg">
                Type: <strong className="text-white uppercase">{review.type}</strong>
              </span>
              <span className="bg-slate-800 border border-white/5 px-3 py-1 rounded-lg">
                Issues Found: <strong className="text-violet-400">{review.issues?.length || 0}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Original Code Display */}
        <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-5 backdrop-blur-md">
          <h3 className="text-slate-300 font-semibold text-sm mb-3">Submitted Code Snippet</h3>
          <pre className="bg-slate-950 p-4 rounded-xl text-xs font-mono text-slate-300 overflow-x-auto border border-white/5 max-h-64">
            <code>{review.code}</code>
          </pre>
        </div>

        {/* Identified Issues List */}
        <div>
          <h3 className="text-slate-400 font-semibold text-xs uppercase tracking-widest mb-4">
            Detected Code Issues ({review.issues?.length || 0})
          </h3>

          <div className="space-y-4">
            {review.issues?.map((issue, idx) => {
              const cfg = SEVERITY_CONFIG[issue.severity] || SEVERITY_CONFIG.suggestion;
              return (
                <div
                  key={idx}
                  className={`border rounded-2xl p-5 backdrop-blur-md ${cfg.bg}`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-2.5 h-2.5 rounded-full mt-1.5 ${cfg.dot}`} />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-black/30 border border-current ${cfg.color}`}>
                          {issue.severity}
                        </span>
                        {issue.line && (
                          <span className="text-xs font-mono bg-slate-800 text-slate-300 px-2 py-0.5 rounded">
                            Line {issue.line}
                          </span>
                        )}
                        {issue.category && (
                          <span className="text-xs font-medium text-slate-400 bg-slate-800/60 px-2 py-0.5 rounded">
                            {issue.category}
                          </span>
                        )}
                      </div>
                      <h4 className="text-white font-semibold text-sm mb-1">{issue.message}</h4>
                      {issue.explanation && (
                        <p className="text-slate-400 text-xs leading-relaxed mb-3">{issue.explanation}</p>
                      )}
                      {issue.suggestion && (
                        <div className="bg-black/40 rounded-xl p-3 border border-white/5 text-xs text-slate-300">
                          <strong className="text-violet-400">Recommendation: </strong>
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
      </div>

      {/* Diff Viewer Modal */}
      {showDiff && refactoredCode && (
        <DiffViewer
          originalCode={review.code}
          modifiedCode={refactoredCode}
          language={review.language}
          onClose={() => setShowDiff(false)}
        />
      )}
    </div>
  );
};

export default ReviewDetails;
