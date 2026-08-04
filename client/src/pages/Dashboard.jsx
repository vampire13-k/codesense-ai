import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import Editor from '@monaco-editor/react'
import api from '../services/api'
import { useSocket } from '../hooks/useSocket'
import { logout } from '../store/authSlice'

const LANGUAGES = [
    'javascript', 'typescript', 'python', 'java', 'cpp', 'go', 'rust', 'php'
]

const SEVERITY_CONFIG = {
    critical: { color: 'text-rose-400', bg: 'bg-rose-500/10 border-rose-500/20 hover:border-rose-500/40 hover:bg-rose-500/15', dot: 'bg-rose-400', shadow: 'hover:shadow-[0_0_20px_-5px_rgba(244,63,94,0.3)]' },
    warning: { color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20 hover:border-amber-500/40 hover:bg-amber-500/15', dot: 'bg-amber-400', shadow: 'hover:shadow-[0_0_20px_-5px_rgba(245,158,11,0.3)]' },
    suggestion: { color: 'text-sky-400', bg: 'bg-sky-500/10 border-sky-500/20 hover:border-sky-500/40 hover:bg-sky-500/15', dot: 'bg-sky-400', shadow: 'hover:shadow-[0_0_20px_-5px_rgba(14,165,233,0.3)]' },
}

const ScoreRing = ({ score }) => {
    const radius = 42
    const circumference = 2 * Math.PI * radius
    const offset = circumference - (score / 100) * circumference
    const color = score >= 80 ? '#10b981' : score >= 60 ? '#f59e0b' : '#f43f5e'
    const glow = score >= 80 ? 'rgba(16,185,129,0.4)' : score >= 60 ? 'rgba(245,158,11,0.4)' : 'rgba(244,63,94,0.4)'

    return (
        <div className="relative flex flex-col items-center justify-center">
            <svg width="110" height="110" className="-rotate-90">
                <circle cx="55" cy="55" r={radius} stroke="#1e293b" strokeWidth="8" fill="none" />
                <circle
                    cx="55" cy="55" r={radius}
                    stroke={color} strokeWidth="8" fill="none"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                    style={{
                        transition: 'stroke-dashoffset 1.5s cubic-bezier(0.4, 0, 0.2, 1)',
                        filter: `drop-shadow(0 0 10px ${glow})`
                    }}
                />
            </svg>
            <div className="absolute flex flex-col items-center">
                <span className="text-3xl font-black text-white tracking-tighter drop-shadow-md">{score}</span>
            </div>
        </div>
    )
}

export const Dashboard = () => {
    const [code, setCode] = useState('')
    const [language, setLanguage] = useState('javascript')
    const [reviewId, setReviewId] = useState(null)
    const [review, setReview] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)

    const navigate = useNavigate()
    const dispatch = useDispatch()
    const { user } = useSelector((state) => state.auth)
    const socket = useSocket()

    useEffect(() => {
        if (!socket || !reviewId) return
        socket.on(`review:${reviewId}`, (data) => {
            setReview(data)
            setLoading(false)
        })
        return () => socket.off(`review:${reviewId}`)
    }, [socket, reviewId])

    const handleSubmit = async () => {
        if (!code.trim()) return
        try {
            setLoading(true)
            setError(null)
            setReview(null)
            const { data } = await api.post('/review/submit', { code, language, type: 'manual' })
            setReviewId(data.reviewId)
        } catch (error) {
            setError(error.response?.data?.message || 'Failed to submit review')
            setLoading(false)
        }
    }

    const handleLogout = () => {
        dispatch(logout())
        localStorage.removeItem('refreshToken')
        navigate('/login')
    }

    return (
        <div className="min-h-screen bg-slate-950 flex flex-col font-sans selection:bg-violet-500/30">
            {/* Ambient Background Glows */}
            <div className="fixed top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
                <div className="absolute -top-[40%] -left-[20%] w-[70%] h-[70%] rounded-full bg-violet-900/20 blur-[120px]" />
                <div className="absolute -bottom-[40%] -right-[20%] w-[70%] h-[70%] rounded-full bg-indigo-900/20 blur-[120px]" />
            </div>

            {/* Navbar */}
            <nav className="relative z-10 border-b border-white/10 bg-slate-900/50 backdrop-blur-xl px-6 py-4 flex items-center justify-between shadow-2xl shadow-black/50">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-gradient-to-br from-violet-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-violet-500/20 border border-white/10">
                        <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                        </svg>
                    </div>
                    <span className="text-white font-bold tracking-tight text-lg drop-shadow-sm">CodeSense AI</span>
                </div>
                <div className="flex items-center gap-5">
                    <button onClick={() => navigate('/stats')} className="text-gray-400 hover:text-white text-sm transition-colors">
                        Growth
                    </button>
                    <div className="flex items-center gap-3 bg-white/5 rounded-full pl-2 pr-4 py-1.5 border border-white/5">
                        {user?.avatar ? (
                            <img src={user.avatar} alt="" className="w-7 h-7 rounded-full border border-white/20" />
                        ) : (
                            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-slate-700 to-slate-800 border border-white/10 flex items-center justify-center">
                                <span className="text-xs text-white font-medium">{user?.name?.charAt(0) || 'U'}</span>
                            </div>
                        )}
                        <span className="text-slate-300 text-sm font-medium">{user?.name || user?.email}</span>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="text-slate-400 hover:text-white text-sm font-medium transition-colors"
                    >
                        Sign out
                    </button>
                </div>
            </nav>

            {/* Main Content Area */}
            <div className="relative z-10 flex flex-col lg:flex-row flex-1 overflow-hidden p-4 gap-4 max-w-[1920px] mx-auto w-full">

                {/* Left — Editor Panel */}
                <div className="flex flex-col w-full lg:w-1/2 bg-slate-900/40 backdrop-blur-md rounded-2xl border border-white/10 overflow-hidden shadow-2xl flex-shrink-0">
                    {/* Editor toolbar */}
                    <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/5 bg-slate-900/60">
                        <div className="flex items-center gap-3">
                            <div className="flex gap-1.5">
                                <div className="w-3 h-3 rounded-full bg-rose-500/80" />
                                <div className="w-3 h-3 rounded-full bg-amber-500/80" />
                                <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
                            </div>
                            <div className="w-px h-4 bg-white/10 mx-2" />
                            <select
                                value={language}
                                onChange={(e) => setLanguage(e.target.value)}
                                className="bg-slate-800/80 border border-white/10 text-slate-200 text-sm font-medium rounded-lg px-3 py-1.5 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-all hover:bg-slate-800 cursor-pointer appearance-none outline-none"
                            >
                                {LANGUAGES.map(lang => (
                                    <option key={lang} value={lang}>{lang.toUpperCase()}</option>
                                ))}
                            </select>
                        </div>

                        <button
                            onClick={handleSubmit}
                            disabled={loading || !code.trim()}
                            className="group flex items-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:border-white/5 border border-violet-500/50 shadow-lg shadow-violet-900/20 text-white text-sm font-semibold px-5 py-2 rounded-xl transition-all duration-300 disabled:cursor-not-allowed transform hover:-translate-y-0.5 active:translate-y-0"
                        >
                            {loading ? (
                                <>
                                    <svg className="w-4 h-4 animate-spin text-violet-300" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                    </svg>
                                    Reviewing...
                                </>
                            ) : (
                                <>
                                    <svg className="w-4 h-4 transition-transform group-hover:scale-110" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                                    </svg>
                                    Analyze Code
                                </>
                            )}
                        </button>
                    </div>

                    {/* Monaco Editor */}
                    <div className="flex-1 relative bg-[#1e1e1e]">
                        <Editor
                            height="100%"
                            language={language}
                            value={code}
                            onChange={(val) => setCode(val || '')}
                            theme="vs-dark"
                            options={{
                                fontSize: 14,
                                minimap: { enabled: false },
                                scrollBeyondLastLine: false,
                                padding: { top: 24, bottom: 24 },
                                lineNumbers: 'on',
                                renderLineHighlight: 'all',
                                fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
                                cursorBlinking: "smooth",
                                smoothScrolling: true,
                                formatOnPaste: true,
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
                                <div className="relative w-full h-full bg-slate-800/80 backdrop-blur-md rounded-2xl border border-white/10 flex items-center justify-center transform transition-transform duration-500 group-hover:scale-105 group-hover:-rotate-3">
                                    <svg className="w-10 h-10 text-slate-400 group-hover:text-violet-400 transition-colors duration-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                                    </svg>
                                </div>
                            </div>
                            <h3 className="text-xl font-bold text-white mb-2 tracking-tight">Ready for Analysis</h3>
                            <p className="text-slate-400 max-w-sm">Paste your code in the editor and click Analyze Code to receive an AI-powered review.</p>
                        </div>
                    )}

                    {/* Loading state */}
                    {loading && (
                        <div className="flex flex-col items-center justify-center h-full text-center px-8 bg-slate-900/20 backdrop-blur-sm rounded-2xl border border-white/5 m-2">
                            <div className="relative w-24 h-24 mb-8">
                                <div className="absolute inset-0 border-4 border-violet-500/20 rounded-full" />
                                <div className="absolute inset-0 border-4 border-violet-500 rounded-full border-t-transparent animate-spin" />
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <svg className="w-8 h-8 text-violet-400 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                                    </svg>
                                </div>
                            </div>
                            <h3 className="text-xl font-bold text-white mb-2 tracking-tight animate-pulse">Running Analysis...</h3>
                            <p className="text-slate-400 max-w-sm">Our AI is reading your code to identify bugs, security vulnerabilities, and optimizations.</p>
                        </div>
                    )}

                    {/* Error state */}
                    {error && (
                        <div className="p-4">
                            <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 px-5 py-4 rounded-2xl flex items-start gap-3 backdrop-blur-md">
                                <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <div className="flex-1">
                                    <h4 className="font-semibold mb-1">Analysis Failed</h4>
                                    <p className="text-sm opacity-90">{error}</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Review results */}
                    {review && (
                        <div className="p-2 space-y-4">
                            {/* Score Card */}
                            <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl p-6 md:p-8 flex items-center gap-8 shadow-xl">
                                <ScoreRing score={review.score} />
                                <div className="flex-1">
                                    <h2 className="text-white font-bold text-2xl tracking-tight mb-1">Code Quality Score</h2>
                                    <p className="text-slate-300 text-sm mb-3">
                                        {review.score >= 80 ? 'Exceptional code! Very clean and efficient.' : review.score >= 60 ? 'Good start, but room for improvement.' : 'Significant refactoring required.'}
                                    </p>
                                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-white/5 text-sm font-medium text-slate-300">
                                        <svg className="w-4 h-4 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                        </svg>
                                        {review.issues?.length} issue{review.issues?.length !== 1 ? 's' : ''} found
                                    </div>
                                </div>
                            </div>

                            {/* Issues List */}
                            {review.issues?.length > 0 && (
                                <div className="mt-4">
                                    <h3 className="text-slate-400 font-semibold mb-4 text-xs uppercase tracking-widest pl-2">Identified Issues</h3>
                                    <div className="space-y-3">
                                        {review.issues.map((issue, i) => {
                                            const config = SEVERITY_CONFIG[issue.severity] || SEVERITY_CONFIG.suggestion
                                            return (
                                                <div
                                                    key={i}
                                                    className={`border rounded-2xl p-5 backdrop-blur-md transition-all duration-300 cursor-default transform hover:-translate-y-1 ${config.bg} ${config.shadow}`}
                                                >
                                                    <div className="flex items-start gap-4">
                                                        <div className={`w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 shadow-lg ${config.dot}`} />
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex flex-wrap items-center gap-2 mb-2">
                                                                <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-black/20 border border-current ${config.color}`}>
                                                                    {issue.severity}
                                                                </span>
                                                                {issue.line && (
                                                                    <span className="text-slate-400 font-mono text-xs bg-slate-800 px-2 py-0.5 rounded">Ln {issue.line}</span>
                                                                )}
                                                                {issue.category && (
                                                                    <span className="text-slate-400 text-xs font-medium bg-slate-800/50 px-2 py-0.5 rounded">
                                                                        {issue.category}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-white text-base font-semibold mb-1.5">{issue.message}</p>
                                                            {issue.explanation && (
                                                                <p className="text-slate-400 text-sm leading-relaxed mb-3">{issue.explanation}</p>
                                                            )}
                                                            {issue.suggestion && (
                                                                <div className="bg-black/30 rounded-xl px-4 py-3 border border-white/5">
                                                                    <div className="flex items-start gap-2">
                                                                        <svg className="w-4 h-4 text-violet-400 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                                                                        </svg>
                                                                        <div className="text-slate-300 text-sm font-medium leading-relaxed">
                                                                            {issue.suggestion}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* No issues */}
                            {review.issues?.length === 0 && (
                                <div className="bg-emerald-500/10 border border-emerald-500/20 backdrop-blur-md rounded-2xl p-6 text-center transform transition-transform hover:-translate-y-1">
                                    <div className="w-16 h-16 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <svg className="w-8 h-8 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                        </svg>
                                    </div>
                                    <h3 className="text-emerald-400 font-bold text-xl mb-1">Perfect Code!</h3>
                                    <p className="text-emerald-500/70">No issues found. Your code is clean, efficient, and secure.</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

export default Dashboard