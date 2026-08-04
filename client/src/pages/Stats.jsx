import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts'
import api from '../services/api'
import { logout } from '../store/authSlice'

const ScoreBadge = ({ score }) => {
    const color = score >= 80 ? 'text-green-400 bg-green-500/10 border-green-500/20'
        : score >= 60 ? 'text-amber-400 bg-amber-500/10 border-amber-500/20'
            : 'text-red-400 bg-red-500/10 border-red-500/20'
    return (
        <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${color}`}>
            {score}
        </span>
    )
}

const StatCard = ({ label, value, sub, color = 'violet' }) => {
    const colors = {
        violet: 'bg-violet-500/10 border-violet-500/20 text-violet-400',
        green: 'bg-green-500/10 border-green-500/20 text-green-400',
        amber: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
        blue: 'bg-blue-500/10 border-blue-500/20 text-blue-400',
    }
    return (
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
            <p className="text-gray-500 text-sm mb-2">{label}</p>
            <p className={`text-3xl font-bold ${colors[color].split(' ')[2]}`}>{value}</p>
            {sub && <p className="text-gray-600 text-xs mt-1">{sub}</p>}
        </div>
    )
}

const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
        return (
            <div className="bg-gray-800 border border-gray-700 rounded-xl px-4 py-3">
                <p className="text-gray-400 text-xs mb-1">Week {label}</p>
                <p className="text-white font-semibold">{payload[0].value?.toFixed(1)} avg score</p>
                {payload[1] && <p className="text-violet-400 text-xs">{payload[1].value} reviews</p>}
            </div>
        )
    }
    return null
}

export const Stats = () => {
    const [stats, setStats] = useState([])
    const [history, setHistory] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const navigate = useNavigate()
    const dispatch = useDispatch()

    useEffect(() => {
        const fetchData = async () => {
            try {
                setLoading(true)
                setError(null)
                const [statsRes, historyRes] = await Promise.all([
                    api.get('/review/stats'),
                    api.get('/review/history')
                ])
                setStats(statsRes.data.stats)
                setHistory(historyRes.data.history)
            } catch (error) {
                setError(error.response?.data?.message || 'Failed to load stats')
            } finally {
                setLoading(false)
            }
        }
        fetchData()
    }, [])

    const handleLogout = () => {
        dispatch(logout())
        localStorage.removeItem('refreshToken')
        navigate('/login')
    }

    const totalReviews = stats.reduce((sum, s) => sum + s.count, 0)
    const avgScore = stats.length
        ? (stats.reduce((sum, s) => sum + s.avgScore, 0) / stats.length).toFixed(1)
        : 0
    const bestWeek = stats.length
        ? Math.max(...stats.map(s => s.avgScore)).toFixed(1)
        : 0

    const chartData = stats.map(s => ({
        week: `W${s._id}`,
        avgScore: parseFloat(s.avgScore.toFixed(1)),
        reviews: s.count
    }))

    // Category breakdown from history
    const categoryMap = {}
    history.forEach(review => {
        review.issues?.forEach(issue => {
            categoryMap[issue.category] = (categoryMap[issue.category] || 0) + 1
        })
    })
    const categoryData = Object.entries(categoryMap)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6)

    const SEVERITY_CONFIG = {
        critical: { color: 'text-red-400', dot: 'bg-red-400' },
        warning: { color: 'text-amber-400', dot: 'bg-amber-400' },
        suggestion: { color: 'text-blue-400', dot: 'bg-blue-400' },
    }

    return (
        <div className="min-h-screen bg-gray-950">

            {/* Navbar */}
            <nav className="border-b border-gray-800 bg-gray-900 px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <button onClick={() => navigate('/dashboard')} className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                        Back
                    </button>
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-violet-600 rounded-lg flex items-center justify-center">
                            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                            </svg>
                        </div>
                        <span className="text-white font-semibold">Growth Tracker</span>
                    </div>
                </div>
                <button onClick={handleLogout} className="text-gray-500 hover:text-white text-sm transition-colors">
                    Sign out
                </button>
            </nav>

            <div className="max-w-6xl mx-auto px-6 py-8">

                {loading && (
                    <div className="flex items-center justify-center h-64">
                        <div className="flex items-center gap-3 text-gray-400">
                            <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                            </svg>
                            Loading your stats...
                        </div>
                    </div>
                )}

                {error && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-3 rounded-xl">
                        {error}
                    </div>
                )}

                {!loading && !error && (
                    <div className="space-y-8">

                        {/* Header */}
                        <div>
                            <h1 className="text-2xl font-semibold text-white">Your Growth</h1>
                            <p className="text-gray-500 text-sm mt-1">Track your code quality improvement over time</p>
                        </div>

                        {/* Stat cards */}
                        <div className="grid grid-cols-3 gap-4">
                            <StatCard label="Total Reviews" value={totalReviews} sub="all time" color="violet" />
                            <StatCard label="Average Score" value={avgScore} sub="across all weeks" color="blue" />
                            <StatCard label="Best Week Avg" value={bestWeek} sub="highest weekly average" color="green" />
                        </div>

                        {/* Score trend chart */}
                        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
                            <h2 className="text-white font-medium mb-1">Score Trend</h2>
                            <p className="text-gray-500 text-sm mb-6">Weekly average code quality score</p>
                            {chartData.length > 0 ? (
                                <ResponsiveContainer width="100%" height={240}>
                                    <LineChart data={chartData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                                        <XAxis dataKey="week" stroke="#4b5563" tick={{ fill: '#6b7280', fontSize: 12 }} />
                                        <YAxis domain={[0, 100]} stroke="#4b5563" tick={{ fill: '#6b7280', fontSize: 12 }} />
                                        <Tooltip content={<CustomTooltip />} />
                                        <Line
                                            type="monotone" dataKey="avgScore"
                                            stroke="#7c3aed" strokeWidth={2}
                                            dot={{ fill: '#7c3aed', r: 4 }}
                                            activeDot={{ r: 6 }}
                                        />
                                    </LineChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="flex items-center justify-center h-40 text-gray-600 text-sm">
                                    No data yet — submit some reviews to see your trend
                                </div>
                            )}
                        </div>

                        {/* Category breakdown */}
                        {categoryData.length > 0 && (
                            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
                                <h2 className="text-white font-medium mb-1">Issue Categories</h2>
                                <p className="text-gray-500 text-sm mb-6">Most common issue types across your reviews</p>
                                <ResponsiveContainer width="100%" height={200}>
                                    <BarChart data={categoryData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                                        <XAxis dataKey="name" stroke="#4b5563" tick={{ fill: '#6b7280', fontSize: 11 }} />
                                        <YAxis stroke="#4b5563" tick={{ fill: '#6b7280', fontSize: 12 }} />
                                        <Tooltip
                                            contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: '12px' }}
                                            labelStyle={{ color: '#9ca3af' }}
                                            itemStyle={{ color: '#a78bfa' }}
                                        />
                                        <Bar dataKey="count" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        )}

                        {/* Review history */}
                        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
                            <h2 className="text-white font-medium mb-1">Recent Reviews</h2>
                            <p className="text-gray-500 text-sm mb-6">Your last {history.length} code reviews</p>
                            {history.length > 0 ? (
                                <div className="space-y-3">
                                    {history.map((review) => {
                                        const critical = review.issues?.filter(i => i.severity === 'critical').length || 0
                                        const warnings = review.issues?.filter(i => i.severity === 'warning').length || 0
                                        const suggestions = review.issues?.filter(i => i.severity === 'suggestion').length || 0
                                        return (
                                            <div
                                                key={review._id}
                                                onClick={() => navigate(`/review/${review._id}`)}
                                                className="flex items-center justify-between p-4 bg-gray-800/50 border border-gray-700/50 rounded-xl hover:border-gray-600 cursor-pointer transition-colors"
                                            >
                                                <div className="flex items-center gap-4">
                                                    <ScoreBadge score={review.score} />
                                                    <div>
                                                        <p className="text-white text-sm font-medium capitalize">{review.language}</p>
                                                        <p className="text-gray-500 text-xs mt-0.5">
                                                            {new Date(review.createdAt).toLocaleDateString('en-IN', {
                                                                day: 'numeric', month: 'short', year: 'numeric'
                                                            })}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3 text-xs">
                                                    {critical > 0 && <span className="text-red-400">{critical} critical</span>}
                                                    {warnings > 0 && <span className="text-amber-400">{warnings} warnings</span>}
                                                    {suggestions > 0 && <span className="text-blue-400">{suggestions} suggestions</span>}
                                                    <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                                    </svg>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            ) : (
                                <div className="text-center py-8 text-gray-600 text-sm">
                                    No reviews yet — submit your first code review
                                </div>
                            )}
                        </div>

                    </div>
                )}
            </div>
        </div>
    )
}

export default Stats