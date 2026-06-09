import OpenAI, { APIError } from "openai";
import { z } from "zod";
import { WordDefinition } from "@/shared/types/dictionary";
import { LlmProvider } from "@/shared/types/settings";

export type LlmModelSummary = {
  id: string;
  ownedBy: string;
  created: number;
};

export class LlmServiceError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = "LlmServiceError";
    if (options?.cause) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

const RESPONSE_SCHEMA = z.object({
  word: z.string().min(1),
  pronunciation: z.string(),
  concise_definition: z.string(),
  forms: z.record(z.string(), z.string()).optional(),
  definitions: z
    .array(
      z.object({
        pos: z.string(),
        explanation_en: z.string(),
        explanation_cn: z.string(),
        example_en: z.string(),
        example_cn: z.string(),
      })
    )
    .min(1),
  comparison: z
    .array(
      z.object({
        word_to_compare: z.string(),
        analysis: z.string(),
      })
    )
    .optional(),
});

type ParsedDefinition = z.infer<typeof RESPONSE_SCHEMA>;

type SanitizedConfig = {
  apiKey: string;
  baseURL?: string;
  model: string;
};

const DEFAULT_FORMS: Record<string, string> = {
  third_person_singular: "",
  past_tense: "",
  past_participle: "",
  present_participle: "",
  plural: "",
  comparative: "",
  superlative: "",
  singular: "",
};

const SYSTEM_PROMPT = `You are a bilingual dictionary expert. Your task is to analyze the user's input and produce a JSON response.

Rules:
1. The input can be a single word, a phrase, a sentence, or even a typo. Handle all cases gracefully.
2. If the input is a phrase or sentence, provide an overall translation and break down key words/structures.
3. If the input appears to be a typo, provide the most likely intended word's definition and note the correction.
4. Always respond with valid JSON only. Do not include markdown code blocks or any text outside the JSON.
5. Use Chinese double quotes (" ") inside string values if needed, never English double quotes inside JSON strings.
6. For the "word" field, return the corrected/normalized form of the user's input.
7. For pronunciation, use a simplified phonetic guide with syllables separated by dots (e.g., "uhg·zam·pl").
8. The "concise_definition" should give a brief overview (in Chinese for Chinese users, or English if appropriate).
9. Each definition must include: part of speech (pos), English explanation, Chinese explanation, an English example sentence, and its Chinese translation.
10. Comparison section: suggest 2-3 similar words or phrases and explain the nuanced differences.

If the input is a sentence, treat the entire sentence as the "word" and provide its overall meaning in the first definition entry, with grammatical breakdown in subsequent entries if helpful.

Example response structure:
{
  "word": " user's input ",
  "pronunciation": "...",
  "concise_definition": "...",
  "forms": {},
  "definitions": [
    {
      "pos": "...",
      "explanation_en": "...",
      "explanation_cn": "...",
      "example_en": "...",
      "example_cn": "..."
    }
  ],
  "comparison": [
    {
      "word_to_compare": "...",
      "analysis": "..."
    }
  ]
}`;

function sanitizeConfig(config: LlmProvider): SanitizedConfig {
  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    throw new LlmServiceError("LLM API key is missing.");
  }

  const model = config.model.trim();
  if (!model) {
    throw new LlmServiceError("LLM model is missing.");
  }

  const baseURL = (config.baseUrl || "").trim() || undefined;
  return { apiKey, baseURL, model };
}

function createClient(config: LlmProvider) {
  const sanitized = sanitizeConfig(config);
  return {
    client: new OpenAI({
      apiKey: sanitized.apiKey,
      baseURL: sanitized.baseURL,
      dangerouslyAllowBrowser: true,
    }),
    model: sanitized.model,
  };
}

function normalizeLlmError(error: unknown, fallback = "LLM request failed") {
  if (error instanceof LlmServiceError) {
    return error;
  }

  if (error instanceof APIError) {
    return new LlmServiceError(error.message || fallback, { cause: error });
  }

  if (error instanceof Error) {
    return new LlmServiceError(error.message, { cause: error });
  }

  return new LlmServiceError(fallback);
}

function normalizeParsedDefinition(
  parsed: ParsedDefinition,
  fallbackWord: string
): WordDefinition {
  const word = parsed.word.trim() || fallbackWord;
  const forms = Object.entries(parsed.forms || {}).reduce<
    Record<string, string>
  >(
    (acc, [key, value]) => {
      acc[key] = typeof value === "string" ? value.trim() : "";
      return acc;
    },
    { ...DEFAULT_FORMS }
  );

  const sanitizedDefinitions = parsed.definitions.map((definition) => ({
    pos: definition.pos.trim() || "—",
    explanation_en: definition.explanation_en.trim() || "—",
    explanation_cn: definition.explanation_cn.trim() || "—",
    example_en: definition.example_en.trim() || "—",
    example_cn: definition.example_cn.trim() || "—",
  }));

  const sanitizedComparison = (parsed.comparison || []).map((item) => ({
    word_to_compare: item.word_to_compare.trim() || "—",
    analysis: item.analysis.trim() || "—",
  }));

  return {
    word,
    pronunciation: parsed.pronunciation.trim() || word,
    concise_definition:
      parsed.concise_definition.trim() || `Definition for ${word}`,
    forms,
    definitions: sanitizedDefinitions,
    comparison: sanitizedComparison,
  };
}

export function hasLlmCredentials(config: LlmProvider) {
  return Boolean(config.apiKey.trim() && config.model.trim());
}

export async function fetchAvailableModels(
  config: LlmProvider
): Promise<LlmModelSummary[]> {
  try {
    const { client } = createClient(config);
    const page = await client.models.list();
    return page.data
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((model) => ({
        id: model.id,
        ownedBy: model.owned_by,
        created: model.created,
      }));
  } catch (error) {
    throw normalizeLlmError(error, "Unable to load models from the provider.");
  }
}

export async function testLlmConnection(config: LlmProvider) {
  await fetchAvailableModels(config);
}

export async function generateWordRoots(
  word: string,
  meaning: string,
  config: LlmProvider,
  language: "en" | "zh" = "zh"
): Promise<string> {
  const trimmed = word.trim();
  if (!trimmed) throw new LlmServiceError("Word is required.");

  const prompt =
    language === "zh"
      ? `分析英语单词"${trimmed}"（意思：${meaning}）的词根词缀构成。拆解前缀、词根、后缀，并简要说明每个部分的含义。用1-3句话，格式清晰，帮助记忆单词结构。`
      : `Analyze the word "${trimmed}" (meaning: ${meaning}). Break down its prefix, root, and suffix, briefly explaining each part. Keep it to 1-3 sentences.`;

  try {
    const { client, model } = createClient(config);
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.3,
      messages: [{ role: "user", content: prompt }],
    });
    const content = completion.choices[0]?.message?.content?.trim();
    if (!content) throw new LlmServiceError("Empty response from LLM.");
    return content;
  } catch (error) {
    throw normalizeLlmError(error, "Unable to generate word root analysis.");
  }
}

export async function generateMnemonic(
  word: string,
  meaning: string,
  config: LlmProvider,
  language: "en" | "zh" = "zh"
): Promise<string> {
  const trimmed = word.trim();
  if (!trimmed) throw new LlmServiceError("Word is required.");

  const prompt =
    language === "zh"
      ? `为英语单词"${trimmed}"（意思：${meaning}）生成一个简短有趣的记忆技巧。可以是词根拆解、谐音联想、画面故事等方法。只需1-2句话，要有创意，帮助快速记住这个词。`
      : `Generate a brief, creative memory technique for the word "${trimmed}" (meaning: ${meaning}). Use word roots, vivid imagery, rhymes, or a short story hook. Keep it to 1-2 sentences.`;

  try {
    const { client, model } = createClient(config);
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.75,
      messages: [{ role: "user", content: prompt }],
    });
    const content = completion.choices[0]?.message?.content?.trim();
    if (!content) throw new LlmServiceError("Empty response from LLM.");
    return content;
  } catch (error) {
    throw normalizeLlmError(error, "Unable to generate a memory tip.");
  }
}

export async function generateDefinitionFromLlm(
  word: string,
  config: LlmProvider
): Promise<WordDefinition> {
  const trimmed = word.trim();
  if (!trimmed) {
    throw new LlmServiceError("Word is required.");
  }

  try {
    const { client, model } = createClient(config);

    // Use json_object mode instead of zodResponseFormat for better compatibility
    // with providers like DeepSeek that don't support JSON Schema structured outputs.
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: trimmed,
        },
      ],
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new LlmServiceError("LLM response was empty.");
    }

    // Some providers may wrap JSON in markdown code blocks — strip them.
    const cleaned = content
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new LlmServiceError("LLM returned invalid JSON.");
    }

    // Validate with Zod
    const validated = RESPONSE_SCHEMA.parse(parsed);

    return normalizeParsedDefinition(validated, trimmed);
  } catch (error) {
    throw normalizeLlmError(
      error,
      "Unable to generate a definition with the configured model."
    );
  }
}
