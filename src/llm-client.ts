import { requestUrl } from "obsidian";
import { slugify } from "./concept-index.ts";

export interface ConceptSnippet {
  filePath: string;
  excerpt: string;
}

interface ChatCompletionResponse {
  choices: Array<{ message: { content: string } }>;
}

// ── LLM Client ────────────────────────────────────────────────────────────────

export class LlmClient {
  constructor(
    private readonly baseUrl: string,
    private readonly modelName: string,
    private readonly extractionSystemPrompt: string,
    private readonly summarySystemPrompt: string,
    private readonly interConceptLinksPrompt: string,
  ) {}

  // ── Concept extraction ────────────────────────────────────────────────────

  async extractConcepts(
    content: string,
    filePath: string,
    maxConcepts: number,
  ): Promise<string[]> {
    const system = this.extractionSystemPrompt.replace("{MAX}", String(maxConcepts));
    const user = `Extract the key concepts from this note.\n\nFile: ${filePath}\n\nContent:\n${content}`;
    const text = await this.complete(system, user);
    return parseConcepts(text, maxConcepts);
  }

  // ── Concept summarization ─────────────────────────────────────────────────

  async summarizeConcept(conceptName: string, snippets: ConceptSnippet[]): Promise<string> {
    const excerpts = snippets
      .map((s) => `--- [[${s.filePath}]] ---\n${s.excerpt}`)
      .join("\n\n");
    const user = `Concept: ${conceptName}\n\nThe following excerpts are from notes in this vault that discuss this concept:\n\n${excerpts}\n\nWrite a summary paragraph for the concept node file.`;
    return await this.complete(this.summarySystemPrompt, user);
  }

  // ── Inter-concept linking ─────────────────────────────────────────────────

  /**
   * Given a concept and the full list of other concept display names in the vault,
   * returns slugs of concepts the LLM judges to be semantically related.
   * Cross-references returned names against knownSlugs to avoid hallucination.
   */
  async findRelatedConcepts(
    conceptName: string,
    allConceptNames: string[],
    knownSlugByName: Map<string, string>,
    maxRelated: number,
  ): Promise<string[]> {
    if (allConceptNames.length === 0) return [];

    const list = allConceptNames.map((n) => `- ${n}`).join("\n");
    const system = this.interConceptLinksPrompt
      .replace(/\{CONCEPT\}/g, conceptName)
      .replace(/\{MAX\}/g, String(maxRelated))
      .replace(/\{LIST\}/g, list);

    const user = `Find concepts related to "${conceptName}" from the list above.`;
    const text = await this.complete(system, user);

    // Parse returned names and map back to slugs; discard unrecognised names
    const names = parseStringArray(text, maxRelated);
    const result: string[] = [];
    for (const name of names) {
      // Try exact match first, then slugified match
      const slug = knownSlugByName.get(name.toLowerCase()) ?? knownSlugByName.get(slugify(name));
      if (slug) result.push(slug);
    }
    return result;
  }

  // ── Core completion ───────────────────────────────────────────────────────

  private async complete(system: string, user: string): Promise<string> {
    const response = await requestUrl({
      url: `${this.baseUrl}/chat/completions`,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.modelName,
        temperature: 0.1,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });

    if (response.status < 200 || response.status >= 300) {
      throw new Error(
        `LLM request failed (${response.status}): ${response.text?.slice(0, 200) ?? ""}`,
      );
    }

    const payload = response.json as ChatCompletionResponse;
    return payload.choices?.[0]?.message?.content?.trim() ?? "";
  }
}

// ── Parsing helpers ───────────────────────────────────────────────────────────

export function parseConcepts(raw: string, maxConcepts: number): string[] {
  return parseStringArray(raw, maxConcepts).map((s) => slugify(s)).filter(Boolean);
}

function parseStringArray(raw: string, limit: number): string[] {
  // Try clean JSON parse first
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      return arr
        .filter((item): item is string => typeof item === "string")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, limit);
    }
  } catch {
    // fall through to regex fallback
  }

  // Regex fallback: extract anything inside double quotes
  const matches = Array.from(raw.matchAll(/"([^"]+)"/g), (m) => m[1]);
  return matches
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, limit);
}
