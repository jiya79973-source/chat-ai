const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    preferences: {
      assistantName: { type: String, default: "Mira", maxlength: 30 },
      theme: { type: String, enum: ["light", "dark"], default: "light" },
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("User", userSchema);
