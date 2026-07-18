import mongoose from "mongoose";

const ReviewSchema = mongoose.Schema({
    
    userId:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},
    type: { type: String, enum: ['pr', 'manual'], required:true },
    status: {type:String,enum:['pending','processing','completed','failed'],default:'pending'},
    code: { type: String, required: true },
    language: { type: String, required: true },
    score: { type: Number,min:0,max:100},
    issues: [
    {
        line: { type: Number },
        severity: { type: String, enum: ['critical', 'warning', 'suggestion'] },
            message: { type: String },
            category: { type: String },
            explanation: { type: String },
        suggestion:{type:String}
    }
],
    prNumber: { type: Number },
    // repoId:{}
        
}, {
    timestamps:true
});

export default mongoose.model('Review',ReviewSchema)