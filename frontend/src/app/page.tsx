"use client";

import {
  ArrowUp,
  Check,
  Command,
  Compass,
  Copy,
  Feather,
  Heart,
  Lightbulb,
  LogOut,
  Menu,
  MessageCircle,
  MoreHorizontal,
  PanelLeftClose,
  Plus,
  Search,
  Send,
  Settings2,
  Sparkles,
  Sun,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";

type User = {
  id: string;
  name: string;
  email: string;
  preferences: { assistantName: string; theme: "light" | "dark" };
};
type Message = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  feedback?: "up" | "down" | null;
  createdAt?: string;
};
type Conversation = { _id: string; title: string; updatedAt: string };

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";
const SOCKET_URL = process.env.NEXT_PUBLIC_API_URL
  ? process.env.NEXT_PUBLIC_API_URL.replace(/\/api\/?$/, "")
  : "http://localhost:4000";

async function request<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });
  } catch {
    throw new Error("Can’t reach the API. Make sure the backend is running on port 4000.");
  }
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error || "Something went wrong. Please try again.");
  return body as T;
}

const prompts = [
  { icon: Lightbulb, label: "Help me think", text: "Help me think through a decision I'm trying to make." },
  { icon: Feather, label: "Write something", text: "Help me write a thoughtful message about " },
  { icon: Compass, label: "Explore an idea", text: "I have an idea I'd love to explore: " },
];

export default function Home() {
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [assistantName, setAssistantName] = useState("Mira");
  const [darkMode, setDarkMode] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const [search, setSearch] = useState("");
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">("checking");
  const [authError, setAuthError] = useState("");
  const messagesEnd = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const activeConversationRef = useRef(activeId);

  useEffect(() => {
    activeConversationRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    const saved = window.localStorage.getItem("mira-token");
    if (saved) {
      request<{ user: User }>("/auth/me", saved)
        .then(({ user: account }) => {
          setToken(saved);
          setUser(account);
          setAssistantName(account.preferences.assistantName);
          setDarkMode(account.preferences.theme === "dark");
        })
        .catch(() => {
          window.localStorage.removeItem("mira-token");
        })
        .finally(() => setChecking(false));
    } else {
      window.setTimeout(() => setChecking(false), 0);
    }
    fetch(`${API_URL}/health`)
      .then((response) => setApiStatus(response.ok ? "online" : "offline"))
      .catch(() => setApiStatus("offline"));
  }, []);

  useEffect(() => {
    if (!user || !token) return;
    request<{ conversations: Conversation[] }>("/conversations", token)
      .then(({ conversations: recent }) => {
        setConversations(recent);
        if (recent.length) setActiveId(recent[0]._id);
      })
      .catch((reason: Error) => setError(reason.message));
  }, [user, token]);

  useEffect(() => {
    if (!token || !user) return;
    const socket = io(SOCKET_URL, { auth: { token }, transports: ["websocket", "polling"] });
    socketRef.current = socket;
    socket.on("chat:messages", (payload: { conversationId: string; messages: Message[] }) => {
      if (payload.conversationId !== activeConversationRef.current) return;
      setMessages((existing) => {
        const next = [...existing];
        payload.messages.forEach((item) => {
          if (!next.some((message) => message.id && message.id === item.id)) next.push(item);
        });
        return next;
      });
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, user]);

  useEffect(() => {
    if (!activeId || !token) return;
    let active = true;
    request<{ messages: Message[] }>(`/conversations/${activeId}/messages`, token)
      .then(({ messages: history }) => {
        if (active) setMessages(history.map((message: Message & { _id?: string }) => ({ ...message, id: message.id || message._id })));
      })
      .catch((reason: Error) => {
        if (active) setError(reason.message);
      });
    socketRef.current?.emit("conversation:join", activeId);
    return () => {
      active = false;
    };
  }, [activeId, token]);

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  const logout = useCallback(() => {
    window.localStorage.removeItem("mira-token");
    setToken("");
    setUser(null);
    setMessages([]);
    setConversations([]);
    setActiveId("");
  }, []);

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      email: String(form.get("email") || ""),
      password: String(form.get("password") || ""),
      ...(authMode === "register" ? { name: String(form.get("name") || "") } : {}),
    };
    try {
      const result = await request<{ token: string; user: User }>(
        `/auth/${authMode === "register" ? "register" : "login"}`,
        "",
        { method: "POST", body: JSON.stringify(payload) },
      );
      window.localStorage.setItem("mira-token", result.token);
      setToken(result.token);
      setUser(result.user);
      setAssistantName(result.user.preferences.assistantName);
      setDarkMode(result.user.preferences.theme === "dark");
    } catch (reason) {
      setAuthError(reason instanceof Error ? reason.message : "Could not sign in.");
    }
  };

  const sendMessage = async (value = draft) => {
    const content = value.trim();
    if (!content || sending || !token) return;
    setError("");
    setDraft("");
    setSending(true);
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    try {
      const result = await request<{
        conversationId: string;
        title: string;
        messages: Message[];
      }>("/chat", token, {
        method: "POST",
        body: JSON.stringify({ content, ...(activeId ? { conversationId: activeId } : {}) }),
      });
      setActiveId(result.conversationId);
      setMessages((existing) => {
        const next = [...existing];
        result.messages.forEach((item) => {
          if (!next.some((message) => message.id && message.id === item.id)) next.push(item);
        });
        return next;
      });
      setConversations((existing) => {
        const updated: Conversation = { _id: result.conversationId, title: result.title, updatedAt: new Date().toISOString() };
        return [updated, ...existing.filter((conversation) => conversation._id !== result.conversationId)];
      });
      socketRef.current?.emit("conversation:join", result.conversationId);
    } catch (reason) {
      setDraft(content);
      setError(reason instanceof Error ? reason.message : "Your message could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const startNewChat = () => {
    setActiveId("");
    setMessages([]);
    setError("");
    setDraft("");
    setMobileSidebar(false);
    textareaRef.current?.focus();
  };

  const selectConversation = (id: string) => {
    setActiveId(id);
    setError("");
    setMobileSidebar(false);
  };

  const rateMessage = async (id: string | undefined, rating: "up" | "down") => {
    if (!id) return;
    try {
      await request(`/chat/messages/${id}/feedback`, token, { method: "POST", body: JSON.stringify({ rating }) });
      setMessages((existing) => existing.map((message) => message.id === id ? { ...message, feedback: rating } : message));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your feedback.");
    }
  };

  const savePreferences = async () => {
    try {
      const { preferences } = await request<{ preferences: User["preferences"] }>("/preferences", token, {
        method: "PATCH",
        body: JSON.stringify({ assistantName: assistantName.trim() || "Mira", theme: darkMode ? "dark" : "light" }),
      });
      setAssistantName(preferences.assistantName);
      setUser((current) => current ? { ...current, preferences } : current);
      setSettingsOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your preferences.");
    }
  };

  const copyMessage = async (message: Message) => {
    await navigator.clipboard.writeText(message.content);
    setCopiedId(message.id || message.content);
    window.setTimeout(() => setCopiedId(""), 1500);
  };

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const filteredConversations = conversations.filter((conversation) => conversation.title.toLowerCase().includes(search.toLowerCase()));

  if (checking) {
    return <main className="loading-screen"><div className="brand-mark"><Sparkles size={20} /></div><span>Just a moment…</span></main>;
  }

  if (!user) {
    return (
      <main className="auth-page">
        <div className="auth-decoration decoration-one" /><div className="auth-decoration decoration-two" />
        <section className="auth-card">
          <div className="auth-brand"><div className="brand-mark"><Sparkles size={20} /></div><span>mira</span></div>
          <div className="auth-intro">
            <p className="eyebrow">{authMode === "login" ? "YOUR THOUGHTFUL AI COMPANION" : "A LITTLE SPACE, JUST FOR YOU"}</p>
            <h1>{authMode === "login" ? <>A clearer mind<br />starts <span>here.</span></> : <>Make room for<br /><span>what’s next.</span></>}</h1>
            <p className="auth-copy">{authMode === "login" ? "Good to have you back. Pick up where your curiosity left off." : "Create your account and start a conversation worth having."}</p>
          </div>
          <form className="auth-form" onSubmit={submitAuth}>
            {authMode === "register" && <label>Your name<input name="name" type="text" placeholder="How should we call you?" autoComplete="name" required maxLength={60} /></label>}
            <label>Email address<input name="email" type="email" placeholder="you@example.com" autoComplete="email" required /></label>
            <label>Password<input name="password" type="password" placeholder="At least 8 characters" autoComplete={authMode === "register" ? "new-password" : "current-password"} minLength={8} required /></label>
            {authError && <p className="error-banner" role="alert">{authError}</p>}
            <button className="auth-submit" type="submit">{authMode === "login" ? "Sign in" : "Create account"}<ArrowUp size={17} /></button>
          </form>
          <p className="auth-switch">{authMode === "login" ? "New around here?" : "Already have an account?"}{" "}
            <button onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setAuthError(""); }}>
              {authMode === "login" ? "Create an account" : "Sign in"}
            </button>
          </p>
          <p className={`service-status ${apiStatus}`}><span />{apiStatus === "online" ? "Connected to your workspace" : apiStatus === "offline" ? "API offline — start the backend to continue" : "Connecting to your workspace…"}</p>
        </section>
        <p className="auth-footnote"><Heart size={12} /> A little more human, one conversation at a time.</p>
      </main>
    );
  }

  return (
    <main className={`app-shell ${darkMode ? "dark-mode" : ""}`}>
      {mobileSidebar && <button className="mobile-backdrop" aria-label="Close menu" onClick={() => setMobileSidebar(false)} />}
      <aside className={`sidebar ${mobileSidebar ? "sidebar-open" : ""}`}>
        <div className="sidebar-top">
          <a className="brand" href="#" onClick={(event) => { event.preventDefault(); startNewChat(); }}>
            <div className="brand-mark"><Sparkles size={19} /></div><span>mira</span><span className="brand-period">.</span>
          </a>
          <button className="icon-button sidebar-collapse" aria-label="Close sidebar" onClick={() => setMobileSidebar(false)}><PanelLeftClose size={18} /></button>
        </div>
        <button className="new-chat-button" onClick={startNewChat}><Plus size={17} /><span>New conversation</span><span className="shortcut"><Command size={11} /> K</span></button>
        <div className="side-search"><Search size={15} /><input aria-label="Search conversations" placeholder="Find a conversation" value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ F</kbd></div>
        <div className="history-heading"><span>YOUR SPACE</span><button className="text-icon-button" aria-label="New conversation" onClick={startNewChat}><Plus size={15} /></button></div>
        <nav className="conversation-list" aria-label="Your conversations">
          {filteredConversations.map((conversation, index) => (
            <button key={conversation._id} className={`conversation-link ${activeId === conversation._id ? "active" : ""}`} onClick={() => selectConversation(conversation._id)}>
              <MessageCircle size={15} /><span>{conversation.title}</span>
              {index === 0 && <span className="conversation-dot" />}
            </button>
          ))}
          {!filteredConversations.length && <p className="empty-history">{search ? "No matching conversations." : "Your conversations will find a home here."}</p>}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-tip">
          <div className="tip-icon"><Sparkles size={14} /></div>
          <p>Small steps count.<br /><span>So does asking for help.</span></p>
          <span className="tip-star">✳</span>
        </div>
        <button className="profile-button" onClick={() => setSettingsOpen(true)}>
          <div className="avatar">{user.name.trim().charAt(0).toUpperCase()}</div>
          <div className="profile-copy"><strong>{user.name}</strong><span>Personal space</span></div>
          <MoreHorizontal size={19} className="profile-more" />
        </button>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMobileSidebar(true)}><Menu size={19} /></button>
          <div className="breadcrumb"><span>My space</span><span className="breadcrumb-slash">/</span><strong>{activeId ? conversations.find((item) => item._id === activeId)?.title || "Conversation" : "New conversation"}</strong></div>
          <div className="topbar-actions">
            <span className={`connection-pill ${apiStatus}`}><span />{apiStatus === "online" ? "All systems lovely" : apiStatus === "offline" ? "Offline" : "Connecting"}</span>
            <button className="icon-button top-settings" aria-label="Preferences" onClick={() => setSettingsOpen(true)}><Settings2 size={18} /></button>
            <button className="top-avatar" aria-label="Account settings" onClick={() => setSettingsOpen(true)}>{user.name.trim().charAt(0).toUpperCase()}</button>
          </div>
        </header>

        <div className="chat-scroll">
          {messages.length === 0 && !sending ? (
            <div className="welcome">
              <div className="welcome-orbit"><div className="welcome-spark"><Sparkles size={24} /></div><span className="orbit-dot orbit-dot-one" /><span className="orbit-dot orbit-dot-two" /><span className="orbit-dot orbit-dot-three" /></div>
              <p className="welcome-kicker"><span /> A FRESH PAGE, {new Date().getHours() < 12 ? "GOOD MORNING" : new Date().getHours() < 18 ? "GOOD AFTERNOON" : "GOOD EVENING"}</p>
              <h1>What’s on your<br /><span>mind today?</span></h1>
              <p className="welcome-copy">No need to have it all figured out. Start anywhere<br className="desktop-break" /> — we’ll work through it together.</p>
              <div className="prompt-grid">
                {prompts.map(({ icon: Icon, label, text }, index) => (
                  <button className="prompt-card" key={label} onClick={() => { setDraft(text); textareaRef.current?.focus(); }}>
                    <span className={`prompt-icon prompt-icon-${index}`}><Icon size={17} /></span><span>{label}</span><ArrowUp className="prompt-arrow" size={15} />
                  </button>
                ))}
              </div>
              <div className="welcome-note"><span className="note-line" /><span>Your thoughts stay yours. Always.</span><span className="note-line" /></div>
            </div>
          ) : (
            <div className="messages-wrap">
              <div className="conversation-date"><span /> TODAY <span /></div>
              {messages.map((message, index) => (
                <article className={`message-row ${message.role === "user" ? "user-row" : "assistant-row"}`} key={message.id || `${message.role}-${index}`}>
                  {message.role === "assistant" && <div className="message-avatar"><Sparkles size={15} /></div>}
                  <div className="message-content">
                    {message.role === "assistant" && <div className="message-author">{assistantName}<span className="author-badge">AI companion</span></div>}
                    <div className="message-bubble">{message.content}</div>
                    {message.role === "assistant" && (
                      <div className="message-tools">
                        <button aria-label="Copy response" onClick={() => void copyMessage(message)}>{copiedId === (message.id || message.content) ? <Check size={14} /> : <Copy size={14} />}</button>
                        <span className="tool-divider" />
                        <button aria-label="Helpful response" className={message.feedback === "up" ? "rated" : ""} onClick={() => void rateMessage(message.id, "up")}><ThumbsUp size={14} /></button>
                        <button aria-label="Not helpful" className={message.feedback === "down" ? "rated" : ""} onClick={() => void rateMessage(message.id, "down")}><ThumbsDown size={14} /></button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
              {sending && <article className="message-row assistant-row"><div className="message-avatar"><Sparkles size={15} /></div><div className="message-content"><div className="message-author">{assistantName}<span className="author-badge">AI companion</span></div><div className="typing-bubble"><span /><span /><span /></div></div></article>}
              <div ref={messagesEnd} />
            </div>
          )}
        </div>

        <div className="composer-area">
          {error && <div className="error-banner chat-error" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")}><X size={15} /></button></div>}
          <div className="composer">
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                event.target.style.height = "auto";
                event.target.style.height = `${Math.min(event.target.scrollHeight, 140)}px`;
              }}
              onKeyDown={onComposerKeyDown}
              placeholder={`Share what’s on your mind…`}
              rows={1}
              maxLength={12000}
              aria-label="Write a message"
            />
            <div className="composer-footer">
              <div className="composer-hint"><span className="hint-sparkle"><Sparkles size={12} /></span><span>Take your time. This is your space.</span></div>
              <div className="composer-send-group"><span className="char-count">{draft.length > 0 ? `${draft.length} / 12,000` : ""}</span><button className="send-button" onClick={() => void sendMessage()} disabled={!draft.trim() || sending} aria-label="Send message">{sending ? <span className="sending-indicator" /> : <Send size={17} />}</button></div>
            </div>
          </div>
          <p className="composer-disclaimer">Mira can make mistakes. Trust your own judgment, too.</p>
        </div>
      </section>

      {settingsOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}>
        <section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <div className="modal-heading"><div><p className="eyebrow">MAKE IT YOURS</p><h2 id="settings-title">Your preferences</h2></div><button className="icon-button" aria-label="Close preferences" onClick={() => setSettingsOpen(false)}><X size={18} /></button></div>
          <label className="settings-label">Assistant name<input value={assistantName} onChange={(event) => setAssistantName(event.target.value)} maxLength={30} /></label>
          <button className="theme-setting" onClick={() => setDarkMode((current) => !current)}><span className="theme-setting-icon"><Sun size={17} /></span><span><strong>Evening mode</strong><small>A softer look for late-night thoughts</small></span><span className={`toggle ${darkMode ? "toggle-on" : ""}`}><span /></span></button>
          <div className="settings-account"><div className="avatar">{user.name.trim().charAt(0).toUpperCase()}</div><div><strong>{user.name}</strong><span>{user.email}</span></div></div>
          <div className="modal-actions"><button className="signout-button" onClick={logout}><LogOut size={15} />Sign out</button><button className="save-button" onClick={() => void savePreferences()}>Save changes</button></div>
        </section>
      </div>}
    </main>
  );
}
