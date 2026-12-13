import { GoogleGenAI, Type } from "@google/genai";

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AIGenerateRequest {
  systemPrompt: string;
  history: ConversationTurn[];
  userMessage: string;
  temperature?: number;
}

export interface AIGenerateResponse {
  replyText: string;
  requestHumanHandoff: boolean;
  handoffReason?: string | null;
  tokensUsed: number;
}

/**
 * Swappable AI provider interface.
 * Implement this interface to swap Gemini, DeepSeek, OpenAI, or any other model.
 */
export interface AIProvider {
  generateReply(request: AIGenerateRequest): Promise<AIGenerateResponse>;
}

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-lite";
const DEFAULT_DEEPSEEK_MODEL = "deepseek-chat";

function parseStructuredReply(
  rawText: string,
  tokensUsed: number
): AIGenerateResponse {
  try {
    const parsed = JSON.parse(rawText) as {
      replyText?: string;
      requestHumanHandoff?: boolean;
      handoffReason?: string;
    };

    return {
      replyText:
        typeof parsed.replyText === "string" && parsed.replyText.trim().length > 0
          ? parsed.replyText.trim()
          : "Thanks for reaching out! Please share your device/item model and issue so our team can help you.",
      requestHumanHandoff: Boolean(parsed.requestHumanHandoff),
      handoffReason: parsed.handoffReason || null,
      tokensUsed,
    };
  } catch {
    return {
      replyText:
        rawText ||
        "Thanks for reaching out! Please share your device/item model and issue so our team can assist you.",
      requestHumanHandoff: false,
      handoffReason: null,
      tokensUsed,
    };
  }
}

class GeminiAIProvider implements AIProvider {
  private client: GoogleGenAI;
  private model: string;

  constructor(apiKey: string, model = DEFAULT_GEMINI_MODEL) {
    this.client = new GoogleGenAI({ apiKey });
    this.model = model;
  }

  async generateReply(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const contents = [
      ...request.history.map((turn) => ({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.content }],
      })),
      {
        role: "user",
        parts: [{ text: request.userMessage }],
      },
    ];

    const response = await this.client.models.generateContent({
      model: this.model,
      contents,
      config: {
        systemInstruction: request.systemPrompt,
        temperature: request.temperature ?? 0.3,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            replyText: {
              type: Type.STRING,
              description: "The customer-facing reply text formatted for the active channel.",
            },
            requestHumanHandoff: {
              type: Type.BOOLEAN,
              description:
                "True ONLY when the customer explicitly asks for a human/owner or requires a custom quote/technician inspection that cannot be answered from the price list.",
            },
            handoffReason: {
              type: Type.STRING,
              description:
                "Short reason for human handoff if requestHumanHandoff is true, otherwise empty string.",
            },
          },
          required: ["replyText", "requestHumanHandoff"],
        },
      },
    });

    const rawText = response.text?.trim() || "";
    const tokensUsed =
      (response.usageMetadata?.totalTokenCount ?? 0) ||
      (response.usageMetadata?.promptTokenCount ?? 0) +
        (response.usageMetadata?.candidatesTokenCount ?? 0);

    return parseStructuredReply(rawText, tokensUsed);
  }
}

class DeepSeekAIProvider implements AIProvider {
  private apiKey: string;
  private model: string;

  constructor(apiKey: string, model = DEFAULT_DEEPSEEK_MODEL) {
    this.apiKey = apiKey;
    this.model = model;
  }

  async generateReply(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const jsonSystemPrompt = `${request.systemPrompt}

OUTPUT FORMAT (STRICT JSON):
Respond ONLY with a valid JSON object using this exact shape:
{
  "replyText": "customer-facing reply string formatted for the active channel",
  "requestHumanHandoff": false,
  "handoffReason": ""
}`;

    const response = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        temperature: request.temperature ?? 0.3,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: jsonSystemPrompt },
          ...request.history.map((turn) => ({
            role: turn.role,
            content: turn.content,
          })),
          { role: "user", content: request.userMessage },
        ],
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      throw new Error(`DeepSeek API error (${response.status}): ${errBody}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
    };

    const rawText = data.choices?.[0]?.message?.content?.trim() || "";
    const tokensUsed = data.usage?.total_tokens ?? 0;

    return parseStructuredReply(rawText, tokensUsed);
  }
}

/**
 * Deterministic demo provider used when no AI API key is configured yet.
 * Reads the live service & pricing table, hours, and FAQs injected into systemPrompt.
 */
class DemoAIProvider implements AIProvider {
  async generateReply(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const q = request.userMessage.toLowerCase();
    const isWhatsApp = request.systemPrompt.includes("CHANNEL: WhatsApp");
    const bold = (s: string) => (isWhatsApp ? `*${s}*` : `**${s}**`);

    const nameMatch = request.systemPrompt.match(/- Name: (.+)/);
    const addressMatch = request.systemPrompt.match(/- Address: (.+)/);
    const phoneMatch = request.systemPrompt.match(/- Phone: (.+)/);
    const businessName = nameMatch?.[1]?.trim() || "our shop";
    const address = addressMatch?.[1]?.trim() || "our local shop";
    const phone = phoneMatch?.[1]?.trim() || "";

    const serviceSection =
      request.systemPrompt.split("SERVICE & PRICING TABLE:\n")[1]?.split("\n\nFREQUENTLY ASKED QUESTIONS:")[0] ||
      "";
    const serviceLines = serviceSection
      .split("\n")
      .map((l) => l.replace(/^- /, "").trim())
      .filter(Boolean);

    if (/(human|owner|manager|person|technician|agent|call me|speak to)/.test(q)) {
      return {
        replyText: `I'd be happy to connect you with a technician at ${bold(businessName)}! ${
          phone ? `You can also call us directly at ${phone}.` : ""
        }`,
        requestHumanHandoff: true,
        handoffReason: "Customer requested a human technician",
        tokensUsed: 0,
      };
    }

    if (/(hour|open|close|time|today|weekend|sunday|saturday)/.test(q)) {
      const hoursBlock =
        request.systemPrompt.split("- Business Hours:\n")[1]?.split("\n\nSERVICE & PRICING TABLE:")[0] ||
        "";
      return {
        replyText: `Here are our opening hours at ${bold(businessName)}:\n${hoursBlock}\n\nWalk-ins are welcome!`,
        requestHumanHandoff: false,
        handoffReason: null,
        tokensUsed: 0,
      };
    }

    if (/(where|location|address|map|directions|find you)/.test(q)) {
      return {
        replyText: `You can visit ${bold(businessName)} at:\n${address}${
          phone ? `\nPhone: ${phone}` : ""
        }`,
        requestHumanHandoff: false,
        handoffReason: null,
        tokensUsed: 0,
      };
    }

    const queryWords = q
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !["how", "much", "cost", "price", "for", "the", "and", "with"].includes(w));

    const matchedServices = serviceLines.filter((line) => {
      const lower = line.toLowerCase();
      return queryWords.some((word) => lower.includes(word));
    });

    if (matchedServices.length > 0) {
      const top = matchedServices.slice(0, 3).map((s) => `• ${s}`).join("\n");
      const isCustom = matchedServices.some((s) => s.toLowerCase().includes("custom quote"));
      return {
        replyText: `Here is what we have on our service menu:\n${top}${
          isCustom
            ? "\n\nFor a custom quote, please share your exact device model and issue so a technician can confirm!"
            : "\n\nWalk-ins are welcome during business hours!"
        }`,
        requestHumanHandoff: isCustom,
        handoffReason: isCustom ? "Custom quote requested" : null,
        tokensUsed: 0,
      };
    }

    if (/(price|prices|pricing|cost|quote|menu|repair|service)/.test(q)) {
      const preview = serviceLines.slice(0, 4).map((s) => `• ${s}`).join("\n");
      return {
        replyText: `Here are some of our popular services at ${bold(businessName)}:\n${preview}\n\nWhich device model and issue can I help you quote?`,
        requestHumanHandoff: false,
        handoffReason: null,
        tokensUsed: 0,
      };
    }

    return {
      replyText: `Thanks for messaging ${bold(businessName)}! Tell me your device/item model and the issue you're having, and I'll share exact pricing from our menu right away.`,
      requestHumanHandoff: false,
      handoffReason: null,
      tokensUsed: 0,
    };
  }
}

let cachedProvider: AIProvider | null = null;
const demoProvider = new DemoAIProvider();

export function getAIProvider(): AIProvider {
  const preferred = process.env.AI_PROVIDER?.toLowerCase();
  const deepseekKey = process.env.DEEPSEEK_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  if (preferred === "gemini" && geminiKey) {
    if (!cachedProvider) {
      cachedProvider = new GeminiAIProvider(
        geminiKey,
        process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL
      );
    }
    return cachedProvider;
  }

  if (deepseekKey) {
    if (!cachedProvider) {
      cachedProvider = new DeepSeekAIProvider(
        deepseekKey,
        process.env.DEEPSEEK_MODEL || DEFAULT_DEEPSEEK_MODEL
      );
    }
    return cachedProvider;
  }

  if (geminiKey) {
    if (!cachedProvider) {
      cachedProvider = new GeminiAIProvider(
        geminiKey,
        process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL
      );
    }
    return cachedProvider;
  }

  return demoProvider;
}
