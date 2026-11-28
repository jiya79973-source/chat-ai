const { Router } = require("express");
const { z } = require("zod");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");
const { requireAuth } = require("../middleware/auth");
const { AIProviderError, generateAnswer } = require("../services/ai");

const router = Router();
const chatInput = z.object({
  content: z.string().trim().min(1).max(12000),
  conversationId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
});

router.post("/", requireAuth, async (req, res, next) => {
  const parsed = chatInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Write a message up to 12,000 characters." });

  try {
    const { content, conversationId } = parsed.data;
    const user = await User.findById(req.userId).select("preferences.assistantName");
    if (!user) return res.status(404).json({ error: "Account not found." });
    const assistantName = user.preferences.assistantName || "Mira";
    let conversation;
    const creatingConversation = !conversationId;
    if (conversationId) {
      conversation = await Conversation.findOne({ _id: conversationId, owner: req.userId });
      if (!conversation) return res.status(404).json({ error: "Conversation not found." });
    } else {
      conversation = await Conversation.create({
        owner: req.userId,
        title: content.slice(0, 72) || "New conversation",
      });
    }

    const history = await Message.find({ conversation: conversation.id })
      .sort({ createdAt: 1 })
      .limit(40)
      .select("role content");
    const userMessage = await Message.create({
      conversation: conversation.id,
      owner: req.userId,
      role: "user",
      content,
    });

    let answer;
    try {
      answer = await generateAnswer({
        assistantName,
        history: history.map(({ role, content: text }) => ({ role, content: text })),
        content,
      });
    } catch (error) {
      console.error("Local AI provider request failed:", error.message);
      await userMessage.deleteOne();
      if (creatingConversation) await conversation.deleteOne();
      if (error instanceof AIProviderError) return res.status(error.status).json({ error: error.message });
      return res.status(502).json({ error: "The local AI model could not complete your request." });
    }

    const assistantMessage = await Message.create({
      conversation: conversation.id,
      owner: req.userId,
      role: "assistant",
      content: answer,
    });
    conversation.updatedAt = new Date();
    await conversation.save();

    const messages = [userMessage, assistantMessage].map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      feedback: message.feedback,
      createdAt: message.createdAt,
    }));
    const payload = { conversationId: conversation.id, title: conversation.title, messages };
    req.app.get("io").to(`conversation:${conversation.id}`).emit("chat:messages", {
      conversationId: conversation.id,
      messages,
    });
    return res.json(payload);
  } catch (error) {
    return next(error);
  }
});

router.post("/messages/:id/feedback", requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({ rating: z.enum(["up", "down"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose a valid rating." });
    const message = await Message.findOneAndUpdate(
      { _id: req.params.id, owner: req.userId, role: "assistant" },
      { feedback: parsed.data.rating },
      { new: true },
    );
    if (!message) return res.status(404).json({ error: "Message not found." });
    return res.json({ id: message.id, feedback: message.feedback });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
