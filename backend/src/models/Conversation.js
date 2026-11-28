const mongoose = require("mongoose");

const conversationSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Conversation", conversationSchema);
