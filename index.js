require("dotenv").config({ path: [".env.development.local", ".env"], quiet: true });

const express = require("express");
const OpenAI = require("openai");

const app = express();
app.use(express.json({ limit: "100kb" }));

const MODEL = "gpt-4.1-mini";
const SYSTEM_PROMPT =
  "أنت ORION AI، مساعد ذكي يتحدث العربية، ودود ودقيق. أجب دائماً باللغة العربية الفصحى الواضحة ما لم يطلب المستخدم لغة أخرى.";
const MAX_MESSAGE_LENGTH = 4000;

const openaiApiKey = process.env.OPENAI_API_KEY || process.env.OPENAIAPIKEY;
let openaiClient = null;
function getOpenAIClient() {
  if (!openaiApiKey) return null;
  if (!openaiClient) openaiClient = new OpenAI({ apiKey: openaiApiKey });
  return openaiClient;
}

async function replyViaGateway(message) {
  // "ai" is ESM-only; a dynamic import keeps this CommonJS entrypoint loadable on Vercel.
  const { generateText } = await import("ai");
  const { text } = await generateText({
    model: `openai/${MODEL}`,
    system: SYSTEM_PROMPT,
    prompt: message
  });
  return text;
}

async function replyViaOpenAI(message) {
  const client = getOpenAIClient();
  if (!client) throw new Error("OPENAI_API_KEY is not configured");
  const result = await client.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: message }
    ]
  });
  return result.choices[0]?.message?.content;
}

async function generateReply(message) {
  const providers = openaiApiKey
    ? [["OpenAI", replyViaOpenAI], ["AI Gateway", replyViaGateway]]
    : [["AI Gateway", replyViaGateway]];
  const failures = [];
  for (const [name, provider] of providers) {
    try {
      const reply = await provider(message);
      if (reply && reply.trim()) return reply;
      throw new Error("Empty response");
    } catch (error) {
      failures.push(`${name}:${error.code || error.status || error.name || "error"}`);
      console.error(`ORION ${name} error:`, error.status || "", error.message);
    }
  }
  const error = new Error("All AI providers failed");
  error.code = failures.join(",");
  throw error;
}

app.get("/", (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ORION AI</title>
<style>
body {
  background: #101827;
  color: white;
  font-family: Arial;
  text-align: center;
  padding: 25px;
}
h1 { color: #60a5fa; }
#chat {
  max-width: 600px;
  margin: auto;
}
input {
  width: 70%;
  padding: 14px;
  border-radius: 10px;
  border: none;
}
button {
  padding: 14px;
  background: #2563eb;
  color: white;
  border: none;
  border-radius: 10px;
}
#answer {
  margin-top: 25px;
  text-align: right;
  line-height: 1.8;
  white-space: pre-wrap;
}
</style>
</head>
<body>
<div id="chat">
<h1>🚀 ORION AI</h1>
<h3>مرحباً بك، أنا أوريون مساعدك الذكي</h3>
<p>كيف يمكنني مساعدتك اليوم؟</p>
<input id="msg" placeholder="اكتب رسالتك هنا" aria-label="اكتب رسالتك هنا">
<button id="sendBtn" onclick="send()">إرسال</button>
<div id="answer" aria-live="polite"></div>
</div>

<script>
document.getElementById("msg").addEventListener("keydown", function (e) {
  if (e.key === "Enter" && !(e.isComposing || e.keyCode === 229)) {
    e.preventDefault();
    send();
  }
});

let sending = false;

async function send() {
  const msg = document.getElementById("msg").value;
  const answer = document.getElementById("answer");
  const button = document.getElementById("sendBtn");

  if (!msg.trim() || sending) return;

  sending = true;
  button.disabled = true;
  answer.textContent = "أوريون يفكر...";

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({message: msg})
    });

    let data = {};
    try {
      data = await response.json();
    } catch (parseError) {}

    if (!response.ok || !data.reply) {
      throw new Error(data.error || "حدث خطأ، حاول مرة أخرى.");
    }

    answer.textContent = data.reply;
  } catch (error) {
    answer.textContent = error.message && /[\\u0600-\\u06FF]/.test(error.message)
      ? error.message
      : "حدث خطأ، حاول مرة أخرى.";
  } finally {
    sending = false;
    button.disabled = false;
  }
}
</script>
</body>
</html>
  `);
});

app.post("/api/chat", async (req, res) => {
  try {
    const message = req.body && req.body.message;

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({error: "رسالة غير صالحة"});
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({error: "الرسالة طويلة جداً"});
    }

    const reply = await generateReply(message.trim());

    res.json({ reply });

  } catch (error) {
    console.error("ORION error:", error.message, error.code || "");
    const isBillingIssue = /quota|credit|billing|insufficient/i.test(String(error.code));
    res.status(isBillingIssue ? 503 : 500).json({
      error: isBillingIssue
        ? "خدمة الذكاء الاصطناعي غير متاحة حالياً بسبب نفاد الرصيد. يرجى شحن رصيد حساب OpenAI ثم المحاولة مرة أخرى."
        : "تعذر الاتصال بالذكاء الاصطناعي",
      code: error.code || error.status || "unknown"
    });
  }
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true, openaiKeyConfigured: Boolean(openaiApiKey), model: MODEL });
});

app.use((err, req, res, next) => {
  console.error("ORION request error:", err.message);
  res.status(err.status || 500).json({ error: "طلب غير صالح" });
});

const PORT = process.env.PORT || 3000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log("ORION AI is running on port " + PORT);
  });
}

module.exports = app;
