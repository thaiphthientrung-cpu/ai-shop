// server.js

import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { handleChat } from "./chat.js";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");

// ===== MIDDLEWARE =====
app.use(cors());
app.use(express.json());

// serve giao diện
app.use(express.static(PUBLIC_DIR));

// route gốc luôn trả index.html để tránh "Cannot GET /" khi deploy
app.get("/", (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

// ===== HEALTH CHECK =====
app.get("/health", (req, res) => {
    res.json({
        status: "ok",
        time: new Date().toISOString()
    });
});

// ===== CHAT API =====
app.post("/chat", async (req, res) => {
    try {
        const { message } = req.body;

        if (!message) {
            return res.status(400).json({
                ok: false,
                error: "Missing message"
            });
        }

        const reply = await handleChat(message);

        res.json({
            ok: true,
            reply
        });

    } catch (err) {
        console.error("CHAT ERROR:", err);

        res.status(500).json({
            ok: false,
            error: "Server error"
        });
    }
});

// fallback cho SPA/static route khi deploy (tránh "Not Found")
app.get("*", (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

// ===== START SERVER =====
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`🚀 AI Shop running at http://localhost:${PORT}`);
});