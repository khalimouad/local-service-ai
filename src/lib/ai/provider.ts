import { GoogleGenAI, Type } from "@google/genai";

export type AIProviderId = "auto" | "deepseek" | "openai" | "anthropic" | "gemini";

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
  providerUsed?: string;
  modelUsed?: string;
}

/**
 * Swappable AI provider interface.
 * Implement this interface to swap Gemini, DeepSeek, OpenAI, Claude, or any other model.
 */
export interface AIProvider {
  readonly id: string;
  readonly model: string;
  generateReply(request: AIGenerateRequest): Promise<AIGenerateResponse>;
}

export const PROVIDER_MODEL_OPTIONS: Record<
  Exclude<AIProviderId, "auto">,
  Array<{ value: string; label: string }>
> = {
  deepseek: [
    { value: "deepseek-flash", label: "DeepSeek V4.1 Flash (deepseek-flash)" },
    { value: "deepseek-v4-pro", label: "DeepSeek V4 Pro (deepseek-v4-pro)" },
    { value: "deepseek-chat", label: "DeepSeek Chat (legacy alias)" },
    { value: "deepseek-reasoner", label: "DeepSeek Reasoner (legacy alias)" },
  ],
  openai: [
    { value: "gpt-4o-mini", label: "GPT-4o Mini (fast & affordable)" },
    { value: "gpt-4o", label: "GPT-4o" },
    { value: "gpt-4.1-mini", label: "GPT-4.1 Mini" },
  ],
  anthropic: [
    { value: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku (fast)" },
    { value: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
  ],
  gemini: [
    { value: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite (fast)" },
    { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
    { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
  ],
};

function parseStructuredReply(
  rawText: string,
  tokensUsed: number,
  providerUsed: string,
  modelUsed: string
): AIGenerateResponse {
  // Strip optional markdown code fences if a model wraps JSON
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned) as {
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
      providerUsed,
      modelUsed,
    };
  } catch {
    return {
      replyText:
        rawText ||
        "Thanks for reaching out! Please share your device/item model and issue so our team can assist you.",
      requestHumanHandoff: false,
      handoffReason: null,
      tokensUsed,
      providerUsed,
      modelUsed,
    };
  }
}

function appendJsonInstruction(systemPrompt: string): string {
  return `${systemPrompt}

OUTPUT FORMAT (STRICT JSON):
Respond ONLY with a valid JSON object using this exact shape:
{
  "replyText": "customer-facing reply string formatted for the active channel",
  "requestHumanHandoff": false,
  "handoffReason": ""
}`;
}

class GeminiAIProvider implements AIProvider {
  readonly id = "gemini";
  readonly model: string;
  private client: GoogleGenAI;

  constructor(apiKey: string, model = "gemini-2.5-flash-lite") {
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

    return parseStructuredReply(rawText, tokensUsed, this.id, this.model);
  }
}

class OpenAICompatibleProvider implements AIProvider {
  readonly id: string;
  readonly model: string;
  private apiKey: string;
  private endpoint: string;

  constructor(id: string, endpoint: string, apiKey: string, model: string) {
    this.id = id;
    this.endpoint = endpoint;
    this.apiKey = apiKey;
    this.model = model;
  }

  async generateReply(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const response = await fetch(this.endpoint, {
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
          { role: "system", content: appendJsonInstruction(request.systemPrompt) },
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
      throw new Error(`${this.id} API error (${response.status}): ${errBody}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
    };

    const rawText = data.choices?.[0]?.message?.content?.trim() || "";
    const tokensUsed = data.usage?.total_tokens ?? 0;

    return parseStructuredReply(rawText, tokensUsed, this.id, this.model);
  }
}

class AnthropicAIProvider implements AIProvider {
  readonly id = "anthropic";
  readonly model: string;
  private apiKey: string;

  constructor(apiKey: string, model = "claude-3-5-haiku-latest") {
    this.apiKey = apiKey;
    this.model = model;
  }

  async generateReply(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 1024,
        temperature: request.temperature ?? 0.3,
        system: appendJsonInstruction(request.systemPrompt),
        messages: [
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
      throw new Error(`Anthropic API error (${response.status}): ${errBody}`);
    }

    const data = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };

    const rawText =
      data.content?.find((c) => c.type === "text")?.text?.trim() || "";
    const tokensUsed =
      (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0);

    return parseStructuredReply(rawText, tokensUsed, this.id, this.model);
  }
}

/**
 * Deterministic demo provider used when no AI API key is configured yet.
 */
class DemoAIProvider implements AIProvider {
  readonly id = "demo";
  readonly model = "rule-based-fallback";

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
      request.systemPrompt
        .split("SERVICE & PRICING TABLE:\n")[1]
        ?.split("\n\nFREQUENTLY ASKED QUESTIONS:")[0] || "";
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
        providerUsed: this.id,
        modelUsed: this.model,
      };
    }

    if (/(hour|open|close|time|today|weekend|sunday|saturday)/.test(q)) {
      const hoursBlock =
        request.systemPrompt
          .split("- Business Hours:\n")[1]
          ?.split("\n\nSERVICE & PRICING TABLE:")[0] || "";
      return {
        replyText: `Here are our opening hours at ${bold(businessName)}:\n${hoursBlock}\n\nWalk-ins are welcome!`,
        requestHumanHandoff: false,
        handoffReason: null,
        tokensUsed: 0,
        providerUsed: this.id,
        modelUsed: this.model,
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
        providerUsed: this.id,
        modelUsed: this.model,
      };
    }

    const queryWords = q
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(
        (w) =>
          w.length >= 3 &&
          !["how", "much", "cost", "price", "for", "the", "and", "with"].includes(w)
      );

    const matchedServices = serviceLines.filter((line) => {
      const lower = line.toLowerCase();
      return queryWords.some((word) => lower.includes(word));
    });

    if (matchedServices.length > 0) {
      const top = matchedServices
        .slice(0, 3)
        .map((s) => `• ${s}`)
        .join("\n");
      const isCustom = matchedServices.some((s) =>
        s.toLowerCase().includes("custom quote")
      );
      return {
        replyText: `Here is what we have on our service menu:\n${top}${
          isCustom
            ? "\n\nFor a custom quote, please share your exact device model and issue so a technician can confirm!"
            : "\n\nWalk-ins are welcome during business hours!"
        }`,
        requestHumanHandoff: isCustom,
        handoffReason: isCustom ? "Custom quote requested" : null,
        tokensUsed: 0,
        providerUsed: this.id,
        modelUsed: this.model,
      };
    }

    if (/(price|prices|pricing|cost|quote|menu|repair|service)/.test(q)) {
      const preview = serviceLines
        .slice(0, 4)
        .map((s) => `• ${s}`)
        .join("\n");
      return {
        replyText: `Here are some of our popular services at ${bold(businessName)}:\n${preview}\n\nWhich device model and issue can I help you quote?`,
        requestHumanHandoff: false,
        handoffReason: null,
        tokensUsed: 0,
        providerUsed: this.id,
        modelUsed: this.model,
      };
    }

    return {
      replyText: `Thanks for messaging ${bold(businessName)}! Tell me your device/item model and the issue you're having, and I'll share exact pricing from our menu right away.`,
      requestHumanHandoff: false,
      handoffReason: null,
      tokensUsed: 0,
      providerUsed: this.id,
      modelUsed: this.model,
    };
  }
}

const demoProvider = new DemoAIProvider();

export function getConfiguredProvidersStatus(): Record<
  Exclude<AIProviderId, "auto">,
  boolean
> {
  return {
    deepseek: Boolean(process.env.DEEPSEEK_API_KEY),
    openai: Boolean(process.env.OPENAI_API_KEY),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    gemini: Boolean(process.env.GEMINI_API_KEY),
  };
}

export function getAIProvider(
  preferredProvider?: string | null,
  preferredModel?: string | null,
  overrideApiKey?: string | null
): AIProvider {
  const customKey = overrideApiKey?.trim() || null;
  const deepseekKey = customKey || process.env.DEEPSEEK_API_KEY;
  const openaiKey = customKey || process.env.OPENAI_API_KEY;
  const anthropicKey = customKey || process.env.ANTHROPIC_API_KEY;
  const geminiKey = customKey || process.env.GEMINI_API_KEY;

  const choice = (
    preferredProvider && preferredProvider !== "auto"
      ? preferredProvider
      : process.env.AI_PROVIDER || "auto"
  ).toLowerCase();

  if (choice === "deepseek") {
    if (!deepseekKey) {
      throw new Error(
        "DeepSeek is selected, but no API key is set. Paste your key in Admin -> AI & WhatsApp -> API Key or set DEEPSEEK_API_KEY."
      );
    }
    return new OpenAICompatibleProvider(
      "deepseek",
      "https://api.deepseek.com/chat/completions",
      deepseekKey,
      preferredModel || process.env.DEEPSEEK_MODEL || "deepseek-flash"
    );
  }

  if (choice === "openai") {
    if (!openaiKey) {
      throw new Error(
        "OpenAI is selected, but no API key is set. Paste your key in Admin -> AI & WhatsApp -> API Key or set OPENAI_API_KEY."
      );
    }
    return new OpenAICompatibleProvider(
      "openai",
      "https://api.openai.com/v1/chat/completions",
      openaiKey,
      preferredModel || process.env.OPENAI_MODEL || "gpt-4o-mini"
    );
  }

  if (choice === "anthropic") {
    if (!anthropicKey) {
      throw new Error(
        "Claude (Anthropic) is selected, but no API key is set. Paste your key in Admin -> AI & WhatsApp -> API Key or set ANTHROPIC_API_KEY."
      );
    }
    return new AnthropicAIProvider(
      anthropicKey,
      preferredModel || process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-latest"
    );
  }

  if (choice === "gemini") {
    if (!geminiKey) {
      throw new Error(
        "Google Gemini is selected, but no API key is set. Paste your key in Admin -> AI & WhatsApp -> API Key or set GEMINI_API_KEY."
      );
    }
    return new GeminiAIProvider(
      geminiKey,
      preferredModel || process.env.GEMINI_MODEL || "gemini-2.5-flash-lite"
    );
  }

  // Auto mode: pick the first configured provider
  if (process.env.DEEPSEEK_API_KEY) {
    return new OpenAICompatibleProvider(
      "deepseek",
      "https://api.deepseek.com/chat/completions",
      process.env.DEEPSEEK_API_KEY,
      preferredModel || process.env.DEEPSEEK_MODEL || "deepseek-flash"
    );
  }
  if (process.env.GEMINI_API_KEY) {
    return new GeminiAIProvider(
      process.env.GEMINI_API_KEY,
      preferredModel || process.env.GEMINI_MODEL || "gemini-2.5-flash-lite"
    );
  }
  if (process.env.OPENAI_API_KEY) {
    return new OpenAICompatibleProvider(
      "openai",
      "https://api.openai.com/v1/chat/completions",
      process.env.OPENAI_API_KEY,
      preferredModel || process.env.OPENAI_MODEL || "gpt-4o-mini"
    );
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return new AnthropicAIProvider(
      process.env.ANTHROPIC_API_KEY,
      preferredModel || process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-latest"
    );
  }

  return demoProvider;
}
