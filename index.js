require("dotenv").config();

const express = require("express");
const OpenAI = require("openai");

const app = express();
app.use(express.json());

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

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
<input id="msg" placeholder="اكتب رسالتك هنا">
<button onclick="send()">إرسال</button>
<div id="answer"></div>
</div>

<script>
async function send() {
  const msg = document.getElementById("msg").value;
  const answer = document.getElementById("answer");

  if (!msg.trim()) return;

  answer.textContent = "أوريون يفكر...";

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({message: msg})
    });

    const data = await response.json();

    if (!response.ok) throw new Error(data.error);

    answer.textContent = data.reply;
  } catch (error) {
    answer.textContent = "حدث خطأ، حاول مرة أخرى.";
  }
}
</script>
</body>
</html>
  `);
});

app.post("/api/chat", async (req, res) => {
  try {
    const message = req.body.message;

    if (!message || typeof message !== "string") {
      return res.status(400).json({error: "رسالة غير صالحة"});
    }

    const result = await client.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [
        {
          role: "system",
          content: "أنت ORION AI، مساعد ذكي يتحدث العربية، ودود ودقيق."
        },
        {
          role: "user",
          content: message
        }
      ]
    });

    res.json({
      reply: result.choices[0].message.content
    });

  } catch (error) {
    console.error("ORION error:", error.message);
    res.status(500).json({
      error: "تعذر الاتصال بالذكاء الاصطناعي"
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("ORION AI is running on port " + PORT);
});
