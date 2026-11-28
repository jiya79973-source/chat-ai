# Mira — a thoughtful AI companion

Mira is a full-stack AI chat app with a responsive Next.js interface and an Express API. It supports account registration and login, saved conversations, Socket.IO message events, response feedback, and personal preferences.

## Stack

- **Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS
- **API:** Node.js, Express, Socket.IO
- **Data:** MongoDB with Mongoose
- **AI:** Ollama running a local Qwen 2.5 3B model
- **Authentication:** bcrypt password hashing and signed JWTs

## Run locally

Requirements: Node.js 20+, MongoDB (local or Atlas), and Ollama.

1. Start MongoDB, then configure the API:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

   The example file uses a local MongoDB URI and Ollama defaults. Set `MONGODB_URI` if you use Atlas and replace `JWT_SECRET` with a long random secret. The API refuses to start without the database URI and signing secret.

2. Install Ollama from [ollama.com/download](https://ollama.com/download), then open a terminal and download the model:

   ```powershell
   ollama pull qwen2.5:3b
   ```

3. Start the API in a terminal:

   ```powershell
   Set-Location backend
   npm install
   npm run dev
   ```

   The API listens on `http://localhost:4000`; health check: `http://localhost:4000/api/health`.

4. Start the frontend in a second terminal:

   ```powershell
   Set-Location frontend
   Copy-Item .env.example .env.local
   npm install
   npm run dev
   ```

   Open `http://localhost:3000`.

## API overview

All routes are prefixed with `/api`.

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/auth/register` | Create an account |
| `POST` | `/auth/login` | Sign in |
| `GET` | `/auth/me` | Read the signed-in user |
| `GET` | `/conversations` | List recent conversations |
| `GET` | `/conversations/:id/messages` | Load conversation history |
| `DELETE` | `/conversations/:id` | Delete a conversation and its messages |
| `POST` | `/chat` | Save a message and get an AI response |
| `POST` | `/chat/messages/:id/feedback` | Rate an assistant response |
| `PATCH` | `/preferences` | Update assistant name and theme |

Protected HTTP routes use `Authorization: Bearer <token>`. Socket.IO connections use `{ auth: { token } }` and join an owned conversation with `conversation:join`; new messages are broadcast as `chat:messages`.

## Configuration

See [`backend/.env.example`](./backend/.env.example) and [`frontend/.env.example`](./frontend/.env.example). Set `FRONTEND_URL` in the API environment when the frontend is hosted on another origin. If Ollama runs somewhere other than `http://127.0.0.1:11434`, update `OLLAMA_BASE_URL`. Never commit `.env` files.
