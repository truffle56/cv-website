const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

function loadGeminiApiKey() {
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    return process.env.GEMINI_API_KEY.trim();
  }
  const keysPath = path.join(__dirname, "keys.txt");
  if (!fs.existsSync(keysPath)) return "";

  const lines = fs.readFileSync(keysPath, "utf-8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key === "GEMINI_API_KEY" && value) {
      return value;
    }
  }
  return "";
}

const GEMINI_API_KEY = loadGeminiApiKey();

const STATIC_FILES = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
  "/style.css": { file: "style.css", type: "text/css; charset=utf-8" },
  "/script.js": { file: "script.js", type: "application/javascript; charset=utf-8" },
  "/cv.json": { file: "cv.json", type: "application/json; charset=utf-8" }
};

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function readRequestBody(req, limitBytes = 65536) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > limitBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

async function handleChat(req, res) {
  const apiKey = GEMINI_API_KEY;
  if (!apiKey) {
    return sendJson(res, 503, { error: "GEMINI_API_KEY is not configured on the server." });
  }

  let parsed;
  try {
    const raw = await readRequestBody(req);
    parsed = JSON.parse(raw || "{}");
  } catch {
    return sendJson(res, 400, { error: "Invalid JSON request body." });
  }

  const message = typeof parsed.message === "string" ? parsed.message.trim() : "";
  if (!message) {
    return sendJson(res, 400, { error: "Message is required." });
  }

  const cvData = fs.readFileSync(path.join(__dirname, "cv.json"), "utf-8");
  const systemPrompt = [
    "You are an assistant on Mehmet Kaya's personal CV website.",
    "Answer questions strictly based on the CV data provided below.",
    "Use a confident, calm, and honest tone.",
    "If asked about something not in the CV, clearly say it is not mentioned in Mehmet's CV rather than guessing.",
    "Reply in the same language as the user's question (e.g., Turkish or English).",
    "",
    "CV DATA (JSON):",
    cvData
  ].join("\n");

  const history = Array.isArray(parsed.history) ? parsed.history.slice(-10) : [];
  const contents = history
    .filter((m) => m && (m.role === "user" || m.role === "model") && typeof m.text === "string")
    .map((m) => ({ role: m.role, parts: [{ text: m.text }] }));
  contents.push({ role: "user", parts: [{ text: message }] });

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents
      })
    });

    const data = await response.json();
    if (!response.ok) {
      const msg = data?.error?.message || "Gemini API request failed.";
      return sendJson(res, 502, { error: msg });
    }

    const reply = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("").trim();
    if (!reply) {
      return sendJson(res, 502, { error: "No response generated." });
    }

    return sendJson(res, 200, { reply });
  } catch {
    return sendJson(res, 502, { error: "Failed to reach Gemini API." });
  }
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];

  if (req.method === "POST" && urlPath === "/api/chat") {
    return handleChat(req, res);
  }

  if (req.method === "GET" && STATIC_FILES[urlPath]) {
    const { file, type } = STATIC_FILES[urlPath];
    const filePath = path.join(__dirname, file);
    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(500);
        return res.end("Internal Server Error");
      }
      res.writeHead(200, { "Content-Type": type });
      res.end(content);
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Not Found");
});

server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
