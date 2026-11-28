const { Router } = require("express");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const { requireAuth } = require("../middleware/auth");

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const conversations = await Conversation.find({ owner: req.userId })
      .sort({ updatedAt: -1 })
      .limit(100)
      .select("title createdAt updatedAt");
    return res.json({ conversations });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id/messages", async (req, res, next) => {
  try {
    const conversation = await Conversation.findOne({ _id: req.params.id, owner: req.userId });
    if (!conversation) return res.status(404).json({ error: "Conversation not found." });
    const messages = await Message.find({ conversation: conversation.id })
      .sort({ createdAt: 1 })
      .limit(500)
      .select("role content feedback createdAt");
    return res.json({ messages, conversation });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const conversation = await Conversation.findOneAndDelete({ _id: req.params.id, owner: req.userId });
    if (!conversation) return res.status(404).json({ error: "Conversation not found." });
    await Message.deleteMany({ conversation: conversation.id, owner: req.userId });
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
