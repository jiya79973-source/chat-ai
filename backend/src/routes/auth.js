const { Router } = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const User = require("../models/User");
const { requireAuth } = require("../middleware/auth");

const router = Router();
const credentials = z.object({
  email: z.string().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128),
});

function safeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    preferences: user.preferences,
  };
}

function issueToken(user) {
  const token = jwt.sign({}, process.env.JWT_SECRET, { subject: user.id, expiresIn: "7d" });
  return { token, user: safeUser(user) };
}

router.post("/register", async (req, res, next) => {
  try {
    const parsed = credentials.extend({ name: z.string().trim().min(1).max(60) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const { email, password, name } = parsed.data;
    if (await User.exists({ email })) return res.status(409).json({ error: "An account with that email already exists." });

    const user = await User.create({
      name,
      email,
      passwordHash: await bcrypt.hash(password, 12),
    });
    return res.status(201).json(issueToken(user));
  } catch (error) {
    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const parsed = credentials.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a valid email and password." });
    const user = await User.findOne({ email: parsed.data.email });
    if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }
    return res.json(issueToken(user));
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ error: "Account not found." });
    return res.json({ user: safeUser(user) });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
