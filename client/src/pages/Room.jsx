import { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import Editor from "@monaco-editor/react";
import io from "socket.io-client";
import Navbar from "../components/Navbar";
import api from "../services/api";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:3000";

export const Room = () => {
  const { roomId } = useParams();
  const { user, accessToken } = useSelector((state) => state.auth);

  const [code, setCode] = useState("// Welcome to CodeSense AI Real-Time Collaborative Room!\n// Edit code together with your team and trigger instant AI reviews.\n\nfunction calculateMetrics(items) {\n  return items.reduce((acc, curr) => acc + curr.price, 0);\n}");
  const [language, setLanguage] = useState("javascript");
  const [activeUsers, setActiveUsers] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [review, setReview] = useState(null);
  const [loadingReview, setLoadingReview] = useState(false);

  // GitHub PR tab state
  const [activeTab, setActiveTab] = useState("editor"); // 'editor' | 'github'
  const [prUrl, setPrUrl] = useState("");
  const [prLoading, setPrLoading] = useState(false);
  const [prError, setPrError] = useState(null);

  const socketRef = useRef(null);

  useEffect(() => {
    socketRef.current = io(SOCKET_URL, {
      withCredentials: true,
      auth: { token: accessToken || undefined },
    });

    const socket = socketRef.current;

    socket.emit("room:join", {
      roomId,
      user: {
        id: user?.id || user?._id,
        name: user?.name || user?.email || "Anonymous Dev",
        avatar: user?.avatar,
      },
    });

    socket.on("room:users", (users) => {
      setActiveUsers(users);
    });

    socket.on("room:code-update", ({ code: newCode, language: newLang }) => {
      setCode(newCode);
      if (newLang) setLanguage(newLang);
    });

    socket.on("room:new-chat", (msg) => {
      setChatMessages((prev) => [...prev, msg]);
    });

    socket.on("room:review-started", () => {
      setLoadingReview(true);
      setReview(null);
    });

    return () => {
      socket.disconnect();
    };
  }, [roomId, user, accessToken]);

  const handleCodeChange = (newVal) => {
    const val = newVal || "";
    setCode(val);
    if (socketRef.current) {
      socketRef.current.emit("room:code-change", {
        roomId,
        code: val,
        language,
      });
    }
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    if (socketRef.current) {
      socketRef.current.emit("room:chat-message", {
        roomId,
        message: chatInput.trim(),
      });
    }
    setChatInput("");
  };

  const handleAnalyzeRoomCode = async () => {
    try {
      setLoadingReview(true);
      if (socketRef.current) {
        socketRef.current.emit("room:trigger-review", { roomId });
      }
      const { data } = await api.post("/review/submit", {
        code,
        language,
        type: "manual",
      });
      // Listen for websocket completion
      const reviewId = data.reviewId;
      if (data.cacheHit) {
        setReview({
          score: data.score,
          issues: data.issues || [],
          cacheHit: true,
        });
        setLoadingReview(false);
        return;
      }
      socketRef.current.on(`room:review:${reviewId}`, (revData) => {
        if (revData.status === "failed") {
          alert(revData.errorReason || "Team code review failed. Please retry.");
          setReview(null);
        } else {
          setReview(revData);
        }
        setLoadingReview(false);
      });
    } catch (err) {
      alert(err.response?.data?.message || "Failed to submit code for review");
      setLoadingReview(false);
    }
  };

  const handleAnalyzeGitHubPR = async (e) => {
    e.preventDefault();
    try {
      setPrLoading(true);
      setPrError(null);
      const { data } = await api.post("/github/pr", { prUrl });
      alert(`GitHub PR sent for analysis! Review ID: ${data.reviewId}`);
    } catch (err) {
      setPrError(err.response?.data?.message || "Failed to fetch GitHub PR diff");
    } finally {
      setPrLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col font-sans selection:bg-violet-500/30">
      <Navbar />

      {/* Workspace Header */}
      <div className="bg-slate-900/60 border-b border-white/10 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-white font-bold text-sm">Room: {roomId}</span>
          </div>

          <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg text-xs font-semibold">
            <button
              onClick={() => setActiveTab("editor")}
              className={`px-3 py-1 rounded-md transition-all ${
                activeTab === "editor" ? "bg-violet-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              💻 Collaborative Editor
            </button>
            <button
              onClick={() => setActiveTab("github")}
              className={`px-3 py-1 rounded-md transition-all ${
                activeTab === "github" ? "bg-violet-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              🐙 GitHub PR Review Engine
            </button>
          </div>
        </div>

        {/* Action button */}
        <button
          onClick={handleAnalyzeRoomCode}
          disabled={loadingReview || !code.trim()}
          className="bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-lg transition-all flex items-center gap-2"
        >
          {loadingReview ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Analyzing Team Code...
            </>
          ) : (
            <>⚡ Analyze Team Code</>
          )}
        </button>
      </div>

      {/* Main Workspace Area */}
      <div className="flex-1 flex overflow-hidden p-3 gap-3">
        {/* Left/Middle Column */}
        <div className="flex-1 flex flex-col bg-slate-900/40 border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
          {activeTab === "editor" ? (
            <div className="flex-1 relative bg-[#1e1e1e]">
              <Editor
                height="100%"
                language={language}
                value={code}
                onChange={handleCodeChange}
                theme="vs-dark"
                options={{
                  fontSize: 14,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  padding: { top: 16, bottom: 16 },
                  fontFamily: "'JetBrains Mono', monospace",
                }}
              />
            </div>
          ) : (
            <div className="flex-1 p-8 space-y-6 overflow-y-auto">
              <div className="max-w-xl mx-auto space-y-4">
                <div className="text-center space-y-2">
                  <h2 className="text-xl font-bold text-white">GitHub Pull Request Review Engine</h2>
                  <p className="text-slate-400 text-xs">
                    Paste any public or private GitHub PR URL to fetch the diff and generate automated AI security & performance feedback.
                  </p>
                </div>

                {prError && (
                  <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs p-3 rounded-xl">
                    {prError}
                  </div>
                )}

                <form onSubmit={handleAnalyzeGitHubPR} className="space-y-3">
                  <div>
                    <label className="block text-slate-400 text-xs mb-1">GitHub PR URL</label>
                    <input
                      type="url"
                      placeholder="https://github.com/facebook/react/pull/28000"
                      value={prUrl}
                      onChange={(e) => setPrUrl(e.target.value)}
                      required
                      className="w-full bg-slate-800 border border-white/10 text-white text-xs rounded-xl px-4 py-3 focus:outline-none focus:border-violet-500 font-mono"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={prLoading}
                    className="w-full bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold py-3 rounded-xl transition-all disabled:opacity-50"
                  >
                    {prLoading ? "Fetching PR Diff & Analyzing..." : "🚀 Analyze GitHub PR"}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Review Results Drawer if complete */}
          {review && (
            <div className="border-t border-white/10 bg-slate-900/90 p-4 max-h-60 overflow-y-auto space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-white font-bold text-sm">Review Result Score: <span className="text-emerald-400">{review.score}/100</span></h4>
                <span className="text-xs text-slate-400">{review.issues?.length || 0} issues found</span>
              </div>
              <div className="space-y-2">
                {review.issues?.map((iss, i) => (
                  <div key={i} className="bg-slate-800/60 p-2.5 rounded-xl border border-white/5 text-xs text-slate-300">
                    <strong className="text-rose-400 uppercase mr-2">[{iss.severity}]</strong>
                    {iss.message}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar — Active Developers & Team Chat */}
        <div className="w-80 bg-slate-900/50 border border-white/10 rounded-2xl flex flex-col overflow-hidden">
          {/* Active Users */}
          <div className="p-4 border-b border-white/10 bg-slate-900/80">
            <h3 className="text-white font-bold text-xs uppercase tracking-wider mb-3">
              Connected Developers ({activeUsers.length})
            </h3>
            <div className="flex flex-wrap gap-2">
              {activeUsers.map((u, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 bg-slate-800 px-2.5 py-1 rounded-full border border-white/5 text-xs text-slate-200"
                >
                  <div className="w-2 h-2 rounded-full bg-emerald-400" />
                  {u.name}
                </div>
              ))}
            </div>
          </div>

          {/* Chat Messages */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3 text-xs">
            {chatMessages.length === 0 ? (
              <p className="text-slate-500 text-center py-6">No chat messages yet. Start collaborating!</p>
            ) : (
              chatMessages.map((msg) => (
                <div key={msg.id} className="bg-slate-800/40 p-2.5 rounded-xl border border-white/5">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-violet-400 font-semibold text-[11px]">
                      {msg.user?.name || "Dev"}
                    </span>
                    <span className="text-[9px] text-slate-500">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-slate-200 leading-relaxed">{msg.message}</p>
                </div>
              ))
            )}
          </div>

          {/* Chat Input */}
          <form onSubmit={handleSendChat} className="p-3 border-t border-white/10 bg-slate-900/80 flex gap-2">
            <input
              type="text"
              placeholder="Team chat..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              className="flex-1 bg-slate-800 border border-white/10 text-white text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              className="bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold px-3 py-2 rounded-xl transition-all"
            >
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Room;
