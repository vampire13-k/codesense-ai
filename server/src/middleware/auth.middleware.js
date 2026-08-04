import jwt from "jsonwebtoken"
export const authMiddleWare = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(" ")[1];
    if (!token) {
        return res.status(401).json({
            message: "Token is not exists"
        })
    }
    try {
        const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
        console.log("decoded", decoded);

        req.user = decoded; // attach decoded data to request
        next(); // let the request continue to the controller
    }
    catch (error) {
        return res.status(401).json({ message: "Invalid or expired token" });
    }
}