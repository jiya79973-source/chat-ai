const { Router } = require("express");
const { z } = require("zod");
const User = require("../models/User");
const { requireAuth } = require("../middleware/auth");

const router = Router();
router.patch("/", requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({
      assistantName: z.string().trim().min(1).max(30).optional(),
      theme: z.enum(["light", "dark"]).optional(),
    }).safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data || {}).length === 0) {
      return res.status(400).json({ error: "Provide a valid assistant name or theme." });
    }
    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: Object.fromEntries(Object.entries(parsed.data).map(([key, value]) => [`preferences.${key}`, value])) },
      { new: true },
    );
    if (!user) return res.status(404).json({ error: "Account not found." });
    return res.json({ preferences: user.preferences });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
