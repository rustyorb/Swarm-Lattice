import express from "express";
import path from "path";
import cors from "cors";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import * as cheerio from 'cheerio';
import vm from 'vm';

const PORT = 3000;

async function startServer() {
  const app = express();
  
  app.use(cors());
  app.use(express.json({ limit: "10mb" }));

  // Proxy endpoint for generation
  app.post("/api/generate", async (req, res) => {
    const { provider, apiKey, model, messages, temperature = 0.2, responseFormat } = req.body;
    
    try {
      if (provider === "gemini") {
        const key = apiKey || process.env.GEMINI_API_KEY;
        if (!key) return res.status(400).json({ error: "Gemini API key is required" });
        
        const ai = new GoogleGenAI({ apiKey: key });
        // Format messages for Gemini SDK
        const geminiMessages = messages.map((m: any) => m.content).join("\n\n");
        
        const response = await ai.models.generateContent({
            model: model || "gemini-3.5-flash",
            contents: geminiMessages,
            config: {
                temperature,
                responseMimeType: responseFormat === "json_object" ? "application/json" : "text/plain",
            }
        });
        
        return res.json({ content: response.text });
      }
      
      let url = "";
      let headers: any = { "Content-Type": "application/json" };
      let body: any = { model, messages, temperature };

      if (responseFormat === "json_object" && provider !== "anthropic" && provider !== "openrouter") {
        body.response_format = { type: "json_object" };
      }

      if (provider === "openrouter") {
        url = "https://openrouter.ai/api/v1/chat/completions";
        headers["Authorization"] = `Bearer ${apiKey}`;
        // OpenRouter recommends setting HTTP-Referer and X-Title
        headers["HTTP-Referer"] = "https://swarmlattice.ai";
        headers["X-Title"] = "SwarmLattice";
      } else if (provider === "openai") {
        url = "https://api.openai.com/v1/chat/completions";
        headers["Authorization"] = `Bearer ${apiKey}`;
      } else if (provider === "veniceai") {
        url = "https://api.venice.ai/api/v1/chat/completions";
        headers["Authorization"] = `Bearer ${apiKey}`;
      } else if (provider === "anthropic") {
        url = "https://api.anthropic.com/v1/messages";
        headers["x-api-key"] = apiKey;
        headers["anthropic-version"] = "2023-06-01";
        // Anthropic expects system prompt separately and max_tokens
        const systemMsg = messages.find((m: any) => m.role === "system");
        const userMsgs = messages.filter((m: any) => m.role !== "system");
        body = {
            model,
            max_tokens: 4096,
            temperature,
            messages: userMsgs
        };
        if (systemMsg) body.system = systemMsg.content;
      } else {
        return res.status(400).json({ error: "Unsupported provider" });
      }

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        const err = await response.text();
        throw new Error(`Provider error: ${err}`);
      }

      const rawText = await response.text();
      let data: any;
      try {
        data = JSON.parse(rawText);
      } catch (e) {
        throw new Error(`Provider returned invalid JSON: ${rawText.substring(0, 200)}...`);
      }
      
      if (provider === "anthropic") {
        return res.json({ content: data.content[0].text });
      } else {
        return res.json({ content: data.choices[0].message.content });
      }

    } catch (err: any) {
      console.error("Generate Error:", err);
      res.status(500).json({ error: err.message || "Failed to generate" });
    }
  });

  // Proxy endpoint for models
  app.post("/api/models", async (req, res) => {
    const { provider, apiKey, customUrl } = req.body;
    
    try {
      if (provider === "gemini") {
        // We can just use the provided key or process.env.GEMINI_API_KEY
        const key = apiKey || process.env.GEMINI_API_KEY;
        if (!key) {
           return res.status(400).json({ error: "Gemini API key is required" });
        }
        const ai = new GoogleGenAI({ apiKey: key });
        // @google/genai SDK doesn't easily expose listModels yet without google.generativeai, but actually we can just return a hardcoded list of common Gemini models if it's easier, or use REST.
        // Let's use the REST API to list models
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
        if (!response.ok) {
           throw new Error(`Gemini API error: ${response.status}`);
        }
        const data = await response.json();
        // @ts-ignore
        const models = data.models.map(m => m.name.replace('models/', ''));
        return res.json({ models });
      }

      if (provider === "openrouter") {
        const response = await fetch("https://openrouter.ai/api/v1/models", {
          headers: { "Authorization": `Bearer ${apiKey}` }
        });
        if (!response.ok) throw new Error("OpenRouter error");
        const data = await response.json();
        // @ts-ignore
        return res.json({ models: data.data.map(m => m.id) });
      }

      if (provider === "openai") {
        const response = await fetch("https://api.openai.com/v1/models", {
          headers: { "Authorization": `Bearer ${apiKey}` }
        });
        if (!response.ok) throw new Error("OpenAI error");
        const data = await response.json();
        // @ts-ignore
        return res.json({ models: data.data.map(m => m.id) });
      }

      if (provider === "anthropic") {
        // Anthropic models API requires x-api-key
        const response = await fetch("https://api.anthropic.com/v1/models", {
          headers: { 
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01"
          }
        });
        if (!response.ok) throw new Error("Anthropic error");
        const data = await response.json();
        // @ts-ignore
        return res.json({ models: data.data.map(m => m.id) });
      }

      if (provider === "veniceai") {
        const response = await fetch("https://api.venice.ai/api/v1/models", {
          headers: { "Authorization": `Bearer ${apiKey}` }
        });
        if (!response.ok) throw new Error("VeniceAI error");
        const data = await response.json();
        // @ts-ignore
        return res.json({ models: data.data.map(m => m.id) });
      }

      return res.status(400).json({ error: "Unsupported provider for server-side proxy" });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message || "Failed to fetch models" });
    }
  });

  // Tool: Web Search (using DuckDuckGo HTML scraper)
  app.post("/api/tools/search", async (req, res) => {
    try {
      const { query } = req.body;
      const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
      const fetchRes = await fetch(searchUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
        }
      });
      const html = await fetchRes.text();
      const $ = cheerio.load(html);
      const results: any[] = [];
      $('.result').each((i, el) => {
        if (i >= 5) return;
        const title = $(el).find('.result__title').text().trim();
        const snippet = $(el).find('.result__snippet').text().trim();
        const url = $(el).find('.result__url').attr('href');
        let actualUrl = url;
        if (url && url.startsWith('//duckduckgo.com/l/?uddg=')) {
          try {
            actualUrl = decodeURIComponent(url.split('uddg=')[1].split('&')[0]);
          } catch(e) {}
        }
        if (title && snippet) {
          results.push({ title, snippet, url: actualUrl });
        }
      });
      res.json({ results });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Tool: Web Fetch (Scrape URL content)
  app.post("/api/tools/fetch", async (req, res) => {
    try {
      const { url } = req.body;
      const fetchRes = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0"
        }
      });
      const html = await fetchRes.text();
      const $ = cheerio.load(html);
      $('script, style, noscript, iframe, img, svg, video').remove();
      const text = $('body').text().replace(/\\s+/g, ' ').trim();
      res.json({ text: text.substring(0, 15000) });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Tool: Run Code (Safe-ish eval sandbox)
  app.post("/api/tools/run_code", async (req, res) => {
    try {
      const { code } = req.body;
      let logOutput = "";
      const sandbox = { 
        console: { log: (...args: any[]) => { logOutput += args.join(' ') + '\\n'; } },
        Math, Date, JSON, Array, String, Number, Object
      };
      const context = vm.createContext(sandbox);
      const result = vm.runInContext(code, context, { timeout: 5000 });
      res.json({ result, logs: logOutput });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
