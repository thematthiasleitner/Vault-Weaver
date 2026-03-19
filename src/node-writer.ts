import { App, TFile, TFolder, normalizePath } from "obsidian";
import { ConceptNode } from "./concept-index.ts";
import { ConceptNodeProperty, serializeProperties } from "./settings.ts";

export class NodeWriter {
  constructor(
    private readonly app: App,
    private readonly conceptsFolder: string,
  ) {}

  async updateConceptNode(
    node: ConceptNode,
    summary: string,
    properties: ConceptNodeProperty[],
  ): Promise<void> {
    const filePath = normalizePath(`${this.conceptsFolder}/${node.slug}.md`);
    const today = isoDate();

    const existing = this.app.vault.getAbstractFileByPath(filePath);
    const createdDate =
      existing instanceof TFile ? await this.extractCreatedDate(existing) : today;

    const content = renderConceptNode(
      node,
      summary,
      createdDate,
      today,
      properties,
      this.conceptsFolder,
    );

    if (existing instanceof TFile) {
      await this.app.vault.modify(existing, content);
    } else {
      await this.ensureFolder(this.conceptsFolder);
      await this.app.vault.create(filePath, content);
    }
  }

  /**
   * Reads the existing concept node file and extracts the summary paragraph
   * (the first `> ` blockquote line) without making an LLM call.
   */
  async readExistingSummary(slug: string): Promise<string | null> {
    const filePath = normalizePath(`${this.conceptsFolder}/${slug}.md`);
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) return null;
    try {
      const content = await this.app.vault.cachedRead(file);
      const match = content.match(/^> (.+)$/m);
      return match?.[1]?.trim() ?? null;
    } catch {
      return null;
    }
  }

  private async extractCreatedDate(file: TFile): Promise<string> {
    try {
      const content = await this.app.vault.cachedRead(file);
      const match = content.match(/^---[\s\S]*?^created:\s*(\S+)/m);
      return match?.[1] ?? isoDate();
    } catch {
      return isoDate();
    }
  }

  async deleteConceptNode(slug: string): Promise<void> {
    const filePath = normalizePath(`${this.conceptsFolder}/${slug}.md`);
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (file instanceof TFile) {
      await this.app.vault.trash(file, true);
    }
  }

  private async ensureFolder(folderPath: string): Promise<void> {
    const normalized = normalizePath(folderPath.trim());
    const parts = normalized.split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      const existing = this.app.vault.getAbstractFileByPath(current);
      if (!existing) {
        await this.app.vault.createFolder(current);
      } else if (!(existing instanceof TFolder)) {
        throw new Error(
          `Cannot create folder "${normalized}" — "${current}" already exists as a file.`,
        );
      }
    }
  }
}

// ── Pure rendering function ───────────────────────────────────────────────────

export function renderConceptNode(
  node: ConceptNode,
  summary: string,
  createdDate: string,
  updatedDate: string,
  properties: ConceptNodeProperty[],
  conceptsFolder: string,
): string {
  const title = toTitleCase(node.displayName.replace(/-/g, " "));
  const links = node.filePaths.map((p) => `- [[${p}]]`).join("\n");

  const extraLines = serializeProperties(properties);

  const parts: string[] = [
    "---",
    "type: concept-node",
    `concept: ${node.displayName}`,
    `created: ${createdDate}`,
    `updated: ${updatedDate}`,
    `file_count: ${node.filePaths.length}`,
    "generated_by: vault-weaver",
    ...extraLines,
    "---",
    "",
    `# ${title}`,
    "",
    `> ${summary}`,
    "",
    "## Related Notes",
    "",
    links,
    "",
  ];

  // Related Concepts section — only rendered when inter-concept links exist
  if (node.relatedConcepts.length > 0) {
    const conceptLinks = node.relatedConcepts
      .map((slug) => `- [[${normalizePath(`${conceptsFolder}/${slug}`)}]]`)
      .join("\n");
    parts.push("## Related Concepts", "", conceptLinks, "");
  }

  return parts.join("\n");
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function isoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function toTitleCase(str: string): string {
  return str
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
