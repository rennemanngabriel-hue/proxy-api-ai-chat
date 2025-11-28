// api/ai-chat.js  (Vercel serverless function / Netlify-compatible with minor adjustments)
import fetch from "node-fetch";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  try {
    const body = await req.json();
    const { system, user_question, conversation } = body;

    if (!user_question) {
      res.status(400).json({ error: "Missing question" });
      return;
    }

    // Build a prompt for the model including product knowledge (system) + short conversation history
    // Keep history short to avoid very long prompt.
    const history = (conversation || []).slice(-6).map(m => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`).join("\n");

    const fullPrompt = `
You are ChefBuddy, a friendly professional kitchen assistant for an ecommerce shop selling:
${system}

Conversation history:
${history}

User: ${user_question}

Please answer in German, tone: friendly, professional, concise. If relevant, include a product page link by returning a JSON meta object with product_link (optional). Keep the response short (max ~200 words).
`;

    // Call the OpenAI API (example with Chat Completions via openai.com)
    // Replace URL & payload format with the API you use.
    const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
    if (!OPENAI_API_KEY) {
      res.status(500).json({ error: "Server misconfigured: missing API key" });
      return;
    }

    const openaiResp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type":"application/json",
        "Authorization": `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: "gpt-4o-mini", // oder "gpt-4" / "gpt-3.5-turbo" je nach Verfügbarkeit
        messages: [
          { role: "system", content: "You are ChefBuddy — a professional German-speaking ecommerce kitchen assistant. Answer politely and concisely." },
          { role: "system", content: system || "" },
          { role: "user", content: fullPrompt }
        ],
        max_tokens: 400,
        temperature: 0.1
      })
    });

    if (!openaiResp.ok) {
      const errText = await openaiResp.text();
      console.error("OpenAI error:", errText);
      res.status(502).json({ error: "AI provider error", details: errText });
      return;
    }

    const openaiData = await openaiResp.json();
    // Extract assistant message
    let assistantText = "";
    try {
      assistantText = openaiData.choices?.[0]?.message?.content || openaiData.choices?.[0]?.text || "";
    } catch(e) { assistantText = ""; }

    // Basic heuristic: if assistant mentions "Produktseite" or contains a slug, we could add meta.product_link
    // For safety keep meta empty. Shop owner may extend to map to actual product page.
    res.json({ reply: assistantText, meta: {} });
  } catch (err) {
    console.error("Handler error:", err);
    res.status(500).json({ error: "Server error" });
  }
}
