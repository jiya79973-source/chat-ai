require("dotenv").config();

const http = require("node:http");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const authRoutes = require("./routes/auth");
const conversationRoutes = require("./routes/conversations");
const chatRoutes = require("./routes/chat");
const preferenceRoutes = require("./routes/preferences");

const required = ["MONGODB_URI", "JWT_SECRET"];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

const app = express();
const server = http.createServer(app);
const allowedOrigin = process.env.FRONTEND_URL || "http://localhost:3000";
const io = new Server(server, { cors: { origin: allowedOrigin, methods: ["GET", "POST"] } });
app.set("io", io);

app.use(cors({ origin: allowedOrigin }));
app.use(express.json({ limit: "32kb" }));
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false }));
app.get("/api/health", (_req, res) => res.json({ status: "ok", database: mongoose.connection.readyState === 1 ? "connected" : "disconnected" }));
app.use("/api/auth", authRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/preferences", preferenceRoutes);
app.use((error, _req, res, _next) => {
  console.error(error);
  if (error.code === 11000) return res.status(409).json({ error: "An account with that email already exists." });
  if (error.name === "CastError") return res.status(404).json({ error: "The requested resource was not found." });
  return res.status(500).json({ error: "An unexpected server error occurred." });
});

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Authentication required"));
    socket.data.userId = jwt.verify(token, process.env.JWT_SECRET).sub;
    return next();
  } catch {
    return next(new Error("Invalid session"));
  }
});
io.on("connection", (socket) => {
  socket.on("conversation:join", async (conversationId) => {
    if (!/^[a-f\d]{24}$/i.test(conversationId || "")) return;
    const Conversation = require("./models/Conversation");
    const exists = await Conversation.exists({ _id: conversationId, owner: socket.data.userId });
    if (exists) socket.join(`conversation:${conversationId}`);
  });
});

const port = Number(process.env.PORT) || 4000;
mongoose.connect(process.env.MONGODB_URI).then(() => {
  server.listen(port, () => console.log(`Mira API listening on http://localhost:${port}`));
}).catch((error) => {
  console.error("Could not connect to MongoDB:", error.message);
  process.exit(1);
});
