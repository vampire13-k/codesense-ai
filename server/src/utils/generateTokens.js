import jwt from "jsonwebtoken";

export const generateAccessTokens = async (userId) => {
  const accessToken = jwt.sign(
    {
      userId: userId,
    },
    process.env.JWT_ACCESS_SECRET,
    {
      expiresIn: process.env.JWT_ACCESS_EXPIRY,
    },
  );
  return accessToken;
};

export const generateRefreshToken = async (userId) => {
  const refreshToken = jwt.sign(
    {
      userId: userId,
    },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRY },
  );
  return refreshToken;
};
