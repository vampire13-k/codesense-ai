import mongoose from "mongoose";
import Review from "../models/review.model.js";

export const getReviewStats = async (req, res) => {
    try {
        const userId = req.user.userId;
        const stats = await Review.aggregate([
            {
                $match: {
                    userId: new mongoose.Types.ObjectId(userId),
                    status: 'completed'
                }
            },
            {
                $group: {
                    _id: { $week: '$createdAt' },  // group by week number
                    avgScore: { $avg: '$score' },
                    count: { $sum: 1 }
                }
            },
            { $sort: { '_id': 1 } }  // oldest to newest
        ])
        return res.status(200).json({ stats })
    } catch (error) {
        return res.status(500).json({ message: error.message })
    }
}


export const getReviewHistory = async (req, res) => {
    try {
        const userId = new mongoose.Types.ObjectId(req.user.userId);
        const result = await Review.find({ userId, status: 'completed' })
            .select('score language createdAt issues')
            .sort({ createdAt: -1 })
            .limit(10)
        return res.status(200).json({ history: result })
    }
    catch (error) {
        return res.status(500).json({ message: error.message })
    }
}