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
 * Implement this interface to swap Gemini for OpenAI, Anthropic, or any local model.
 */
export interface AIProvider {
  generateReply(request: AIGenerateRequest): Promise<AIGenerateResponse>;
}

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-lite";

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
}

let cachedProvider: AIProvider | null = null;

export function getAIProvider(): AIProvider {
  if (cachedProvider) return cachedProvider;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY environment variable.");
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  cachedProvider = new GeminiAIProvider(apiKey, model);
  return cachedProvider;
}
