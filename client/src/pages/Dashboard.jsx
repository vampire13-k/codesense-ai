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
    critical: { color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20', dot: 'bg-red-400' },
    warning: { color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20', dot: 'bg-amber-400' },
    suggestion: { color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20', dot: 'bg-blue-400' },
}

const ScoreRing = ({ score }) => {
    const radius = 40
    const circumference = 2 * Math.PI * radius
    const offset = circumference - (score / 100) * circumference
    const color = score >= 80 ? '#22c55e' : score >= 60 ? '#f59e0b' : '#ef4444'

    return (
        <div className="flex flex-col items-center gap-1">
            <svg width="100" height="100" className="-rotate-90">
                <circle cx="50" cy="50" r={radius} stroke="#1f2937" strokeWidth="8" fill="none" />
                <circle
                    cx="50" cy="50" r={radius}
                    stroke={color} strokeWidth="8" fill="none"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                    style={{ transition: 'stroke-dashoffset 1s ease' }}
                />
            </svg>
            <div className="absolute flex flex-col items-center" style={{ marginTop: '-60px' }}>
            </div>
            <span className="text-2xl font-bold text-white -mt-14">{score}</span>
            <span className="text-xs text-gray-500">/ 100</span>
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
        <div className="min-h-screen bg-gray-950 flex flex-col">

            {/* Navbar */}
            <nav className="border-b border-gray-800 bg-gray-900 px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-violet-600 rounded-lg flex items-center justify-center">
                        <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                        </svg>
                    </div>
                    <span className="text-white font-semibold">CodeSense AI</span>
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        {user?.avatar && (
                            <img src={user.avatar} alt="" className="w-7 h-7 rounded-full" />
                        )}
                        <span className="text-gray-400 text-sm">{user?.name || user?.email}</span>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="text-gray-500 hover:text-white text-sm transition-colors"
                    >
                        Sign out
                    </button>
                </div>
            </nav>

            {/* Main */}
            <div className="flex flex-1 overflow-hidden">

                {/* Left — Editor */}
                <div className="flex flex-col w-1/2 border-r border-gray-800">

                    {/* Editor toolbar */}
                    <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800 bg-gray-900">
                        <select
                            value={language}
                            onChange={(e) => setLanguage(e.target.value)}
                            className="bg-gray-800 border border-gray-700 text-gray-300 text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:border-violet-500"
                        >
                            {LANGUAGES.map(lang => (
                                <option key={lang} value={lang}>{lang}</option>
                            ))}
                        </select>
                        <button
                            onClick={handleSubmit}
                            disabled={loading || !code.trim()}
                            className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 disabled:bg-violet-600/40 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-1.5 rounded-lg transition-colors"
                        >
                            {loading ? (
                                <>
                                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                    </svg>
                                    Reviewing...
                                </>
                            ) : (
                                <>
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                    </svg>
                                    Review Code
                                </>
                            )}
                        </button>
                    </div>

                    {/* Monaco Editor */}
                    <div className="flex-1">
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
                                padding: { top: 16, bottom: 16 },
                                lineNumbers: 'on',
                                renderLineHighlight: 'line',
                                fontFamily: 'JetBrains Mono, Fira Code, monospace',
                            }}
                        />
                    </div>
                </div>

                {/* Right — Results */}
                <div className="flex flex-col w-1/2 overflow-y-auto">

                    {/* Empty state */}
                    {!loading && !review && !error && (
                        <div className="flex flex-col items-center justify-center h-full text-center px-8">
                            <div className="w-16 h-16 bg-gray-800 rounded-2xl flex items-center justify-center mb-4">
                                <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                            </div>
                            <p className="text-gray-400 font-medium">No review yet</p>
                            <p className="text-gray-600 text-sm mt-1">Paste your code and click Review Code</p>
                        </div>
                    )}

                    {/* Loading state */}
                    {loading && (
                        <div className="flex flex-col items-center justify-center h-full text-center px-8">
                            <div className="w-16 h-16 bg-violet-500/10 rounded-2xl flex items-center justify-center mb-4">
                                <svg className="w-8 h-8 text-violet-400 animate-spin" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                </svg>
                            </div>
                            <p className="text-white font-medium">Reviewing your code...</p>
                            <p className="text-gray-500 text-sm mt-1">AI is analyzing your code. This takes 10-30 seconds.</p>
                        </div>
                    )}

                    {/* Error state */}
                    {error && (
                        <div className="p-6">
                            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-3 rounded-xl">
                                {error}
                            </div>
                        </div>
                    )}

                    {/* Review results */}
                    {review && (
                        <div className="p-6 space-y-6">

                            {/* Score */}
                            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 flex items-center gap-6">
                                <ScoreRing score={review.score} />
                                <div>
                                    <p className="text-white font-semibold text-lg">Code Quality Score</p>
                                    <p className="text-gray-400 text-sm mt-1">
                                        {review.score >= 80 ? '🟢 Good quality code' : review.score >= 60 ? '🟡 Needs improvement' : '🔴 Significant issues found'}
                                    </p>
                                    <p className="text-gray-500 text-sm mt-2">
                                        {review.issues?.length} issue{review.issues?.length !== 1 ? 's' : ''} found
                                    </p>
                                </div>
                            </div>

                            {/* Issues */}
                            {review.issues?.length > 0 && (
                                <div>
                                    <h3 className="text-white font-medium mb-3 text-sm uppercase tracking-wide">Issues Found</h3>
                                    <div className="space-y-3">
                                        {review.issues.map((issue, i) => {
                                            const config = SEVERITY_CONFIG[issue.severity] || SEVERITY_CONFIG.suggestion
                                            return (
                                                <div key={i} className={`border rounded-xl p-4 ${config.bg}`}>
                                                    <div className="flex items-start gap-3">
                                                        <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${config.dot}`} />
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center gap-2 mb-1">
                                                                <span className={`text-xs font-medium uppercase ${config.color}`}>
                                                                    {issue.severity}
                                                                </span>
                                                                {issue.line && (
                                                                    <span className="text-gray-600 text-xs">Line {issue.line}</span>
                                                                )}
                                                                {issue.category && (
                                                                    <span className="text-gray-600 text-xs">· {issue.category}</span>
                                                                )}
                                                            </div>
                                                            <p className="text-white text-sm font-medium">{issue.message}</p>
                                                            {issue.explanation && (
                                                                <p className="text-gray-400 text-sm mt-1">{issue.explanation}</p>
                                                            )}
                                                            {issue.suggestion && (
                                                                <div className="mt-2 bg-gray-800/50 rounded-lg px-3 py-2">
                                                                    <p className="text-gray-300 text-xs">
                                                                        <span className="text-violet-400 font-medium">Suggestion: </span>
                                                                        {issue.suggestion}
                                                                    </p>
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
                                <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 text-center">
                                    <p className="text-green-400 font-medium">No issues found</p>
                                    <p className="text-gray-500 text-sm mt-1">Your code looks clean!</p>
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