import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { isDatabaseConnected } from "../utils/database.js";

// In-memory user store (replace with MongoDB for production)
const users = [];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const register = async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = String(email || "").trim().toLowerCase();

    if (typeof email !== "string" || !normalizedEmail || typeof password !== "string" || password.length === 0) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ error: "Valid email is required" });
    }

    const exists = isDatabaseConnected()
      ? await User.findOne({ email: normalizedEmail })
      : users.find((u) => u.email === normalizedEmail);

    if (exists) {
      return res.status(409).json({ error: "Email already registered" });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    let user;
    if (isDatabaseConnected()) {
      user = await User.create({
        email: normalizedEmail,
        passwordHash,
        plan: "free",
      });
    } else {
      user = {
        id: String(Date.now()),
        email: normalizedEmail,
        passwordHash,
        plan: "free",
        createdAt: new Date().toISOString(),
      };
      users.push(user);
    }

    const userId = String(user._id || user.id);

    const token = jwt.sign(
      { id: userId },
      process.env.JWT_SECRET || "dev-secret",
      { expiresIn: "7d" }
    );

    res.status(201).json({
      token,
      user: { id: userId, email: user.email, plan: user.plan },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = String(email || "").trim().toLowerCase();

    if (typeof email !== "string" || !normalizedEmail || typeof password !== "string" || password.length === 0) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ error: "Valid email is required" });
    }

    const user = isDatabaseConnected()
      ? await User.findOne({ email: normalizedEmail })
      : users.find((u) => u.email === normalizedEmail);

    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const token = jwt.sign(
      { id: String(user._id || user.id) },
      process.env.JWT_SECRET || "dev-secret",
      { expiresIn: "7d" }
    );

    res.json({
      token,
      user: { id: String(user._id || user.id), email: user.email, plan: user.plan },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
