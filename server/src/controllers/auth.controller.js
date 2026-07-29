import User from "../models/user.model.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  generateAccessTokens,
  generateRefreshToken,
} from "../utils/generatetokens.js";
import axios from "axios";

export const register = async (req, res) => {
  const username = req.body.name;
  const email = req.body.email;
  const password = req.body.password;

  if (!username || !email || !password) {
    return res.status(400).json({
      message: "All fields are required",
    });
  }

  const existingUser = await User.findOne({ email });

  if (existingUser) {
    return res.status(409).json({
      message: "User already exists",
    });
  }

  const hashPassword = await bcrypt.hash(password, 10);

  const newUser = new User({
    name: username,
    email: email,
    password: hashPassword,
  });
  await newUser.save();

  const accessToken = await generateAccessTokens(newUser._id);
  const refreshToken = await generateRefreshToken(newUser._id);

  newUser.refreshToken = refreshToken;
  await newUser.save();

  return res.status(201).json({
    message: "User registered successfully",
    accessToken,
    refreshToken,
    user: {
      id: newUser._id,
      name: newUser.name,
      email: newUser.email,
      plan: newUser.plan,
    },
  });
};

export const login = async (req, res) => {
  const email = req.body.email;
  const password = req.body.password;

  if (!email) {
    return res.status(401).json({
      message: "email is required",
    });
  }

  if (!password) {
    return res.status(401).json({
      message: "password is required",
    });
  }
  const user = await User.findOne({ email });
  if (!user) {
    return res.status(401).json({ message: "Enter a valid email address" });
  }

  const hashedPassword = user.password;

  const validPassword = await bcrypt.compare(password, hashedPassword);
  if (!validPassword) {
    return res.status(401).json({
      message: "Enter a valid password",
    });
  }

  const accessToken = await generateAccessTokens(user._id);
  const refreshToken = await generateRefreshToken(user._id);
  user.refreshToken = refreshToken;
  await user.save();

  return res.status(200).json({
    message: "login successfull",
    accessToken,
    refreshToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      plan: user.plan,
    },
  });
};

export const githubAuth = async (req, res) => {
  const URL = `https://github.com/login/oauth/authorize?client_id=${process.env.GITHUB_CLIENT_ID}&scope=user:email`;
  res.redirect(URL);
};

export const githubCallback = async (req, res) => {
  try {
    const code = req.query.code;
    if (!code) {
      return res.status(400).json({ message: "Authorization code missing" });
    }

    const response = await axios.post(
      "https://github.com/login/oauth/access_token",
      {
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code: code,
      },
      { headers: { Accept: "application/json" } },
    );
    console.log("response", response);

    const token = response.data.access_token;
    if (!token) {
      return res
        .status(500)
        .json({ message: "Failed to obtain GitHub access token" });
    }

    const githubResponse = await axios.get("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${token}` },
    });

    const gitHubUser = githubResponse.data;

    let user = await User.findOne({ githubId: gitHubUser.id });

    if (!user) {
      user = new User({
        name: gitHubUser.name || gitHubUser.login,
        email: gitHubUser.email || null,
        githubId: gitHubUser.id,
        avatar: gitHubUser.avatar_url,
      });
      await user.save();
    }

    const accessToken = await generateAccessTokens(user._id);
    const refreshToken = await generateRefreshToken(user._id);
    user.refreshToken = refreshToken;
    await user.save();

    return res.status(200).json({
      message: "GitHub login successful",
      accessToken,
      refreshToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        plan: user.plan,
      },
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "GitHub authentication failed",
    });
  }
};

export const logout = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const user = await User.findById(req.user.userId);
    user.refreshToken = null;
    await user.save();

    return res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const refresh = async (req, res) => {
  try {
    const refreshToken = req.body.refreshToken;
    if (!refreshToken) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    const user = await User.findOne({ refreshToken });
    if (!user) {
      return res.status(401).json({ message: "Invalid refresh token" });
    }
    jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const accessToken = await generateAccessTokens(user._id);
    return res.status(200).json({
      accessToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        plan: user.plan,
      },
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
