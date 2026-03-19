import { App, Notice, TFile, normalizePath } from "obsidian";
import { ConceptIndex, slugify } from "./concept-index.ts";
import { LlmClient, ConceptSnippet } from "./llm-client.ts";
import { NodeWriter } from "./node-writer.ts";
import { VaultWeaverSettings } from "./settings.ts";

type ActivityLevel = "info" | "warn" | "error";

export class Processor {
  private isProcessing = false;

  constructor(
    private readonly app: App,
    private readonly settings: VaultWeaverSettings,
    private readonly index: ConceptIndex,
    private readonly client: LlmClient,
    private readonly writer: NodeWriter,
    private readonly onLlmStatusChange: (offline: boolean) => void,
    private readonly onActivity: (msg: string, level?: ActivityLevel) => void,
  ) {}

  async tick(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;
    try {
      await this.processOneFile();
    } catch (err) {
      console.warn("[vault-weaver] tick error:", err);
    } finally {
      this.isProcessing = false;
    }
  }

  // ── File selection ─────────────────────────────────────────────────────────

  private pickNextFile(): TFile | null {
    const conceptsFolderNorm = normalizePath(this.settings.conceptsFolder);
    const allFiles = this.app.vault.getMarkdownFiles();

    const candidates = allFiles.filter((f) => {
      if (f.path === conceptsFolderNorm || f.path.startsWith(conceptsFolderNorm + "/")) {
        return false;
      }
      return this.settings.folders.some(
        (folder) =>
          f.path.startsWith(folder + "/") ||
          f.path.startsWith(normalizePath(folder) + "/"),
      );
    });

    const dirty = candidates
      .filter((f) => this.index.isFileDirty(f.path, f.stat.mtime))
      .sort((a, b) => b.stat.mtime - a.stat.mtime);

    if (dirty.length > 0) return dirty[0];

    const stalestPath = this.index.getStalestFilePath(candidates.map((f) => f.path));
    if (!stalestPath) return null;
    return this.app.vault.getFileByPath(stalestPath) ?? null;
  }

  // ── Core processing ────────────────────────────────────────────────────────

  private async processOneFile(): Promise<void> {
    const file = this.pickNextFile();
    if (!file) return;

    const raw = await this.app.vault.cachedRead(file);
    const fullContent = stripFrontmatter(raw);
    if (!fullContent.trim()) return;

    const chunks = splitIntoChunks(
      fullContent,
      this.settings.maxCharsPerFile,
      this.settings.chunkOverlapChars,
    );

    const allConcepts = new Set<string>();
    try {
      for (const chunk of chunks) {
        const concepts = await this.client.extractConcepts(
          chunk,
          file.path,
          this.settings.maxConceptsPerFile,
        );
        concepts.forEach((c) => allConcepts.add(c));
      }
      this.onLlmStatusChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[vault-weaver] concept extraction failed for "${file.path}":`, err);
      this.onActivity(`LLM error for "${file.path}": ${msg.slice(0, 80)}`, "warn");
      this.onLlmStatusChange(true);
      return;
    }

    const newConcepts = Array.from(allConcepts).slice(0, this.settings.maxConceptsPerFile * 2);

    const oldEntry = this.index.getFileEntry(file.path);
    const oldConcepts = oldEntry?.concepts ?? [];
    const added = newConcepts.filter((c) => !oldConcepts.includes(c));
    const removed = oldConcepts.filter((c) => !newConcepts.includes(c));

    for (const slug of removed) this.index.removeFileFromConcept(slug, file.path);
    for (const slug of added) {
      this.index.addFileToConcept(slug, slug.replace(/-/g, " "), file.path);
    }

    this.index.updateFileEntry(file.path, file.stat.mtime, newConcepts);

    const label = file.path.split("/").pop() ?? file.path;
    this.onActivity(
      `Processed "${label}" → ${newConcepts.length} concept${newConcepts.length !== 1 ? "s" : ""}${chunks.length > 1 ? ` (${chunks.length} chunks)` : ""}`,
    );

    const affected = new Set([...added, ...removed, ...newConcepts]);
    for (const slug of affected) {
      await this.maybeUpdateConceptNode(slug);
    }
  }

  // ── Concept node update ────────────────────────────────────────────────────

  private async maybeUpdateConceptNode(slug: string): Promise<void> {
    const node = this.index.getConceptNode(slug);
    if (!node) return;
    if (node.filePaths.length < this.settings.minFilesForConcept) return;

    const nodePath = normalizePath(`${this.settings.conceptsFolder}/${slug}.md`);
    const nodeExists = this.app.vault.getAbstractFileByPath(nodePath) instanceof TFile;
    const latestProcessedAt = this.index.getLatestProcessedAtForFiles(node.filePaths);

    const needsSummaryUpdate = !nodeExists || node.summaryUpdatedAt < latestProcessedAt;

    let summary: string;
    if (needsSummaryUpdate) {
      const snippets = await this.buildSnippets(node.filePaths);
      try {
        summary = await this.client.summarizeConcept(node.displayName, snippets);
      } catch (err) {
        console.warn(`[vault-weaver] summarization failed for concept "${slug}":`, err);
        return;
      }
    } else {
      // Node is fresh — we still need the summary text if inter-concept links need updating
      summary = (await this.writer.readExistingSummary(slug)) ?? "";
      if (!summary) return; // nothing to do
    }

    await this.writer.updateConceptNode(node, summary, this.settings.conceptNodeProperties);

    if (needsSummaryUpdate) {
      this.index.markNodeUpdated(slug);
      this.onActivity(
        nodeExists ? `Updated concept node: ${slug}` : `Created concept node: ${slug}`,
      );
    }

    await this.maybeUpdateInterConceptLinks(slug, summary);
  }

  // ── Inter-concept linking ──────────────────────────────────────────────────

  private async maybeUpdateInterConceptLinks(slug: string, summary: string): Promise<void> {
    if (!this.settings.enableInterConceptLinks) return;

    const node = this.index.getConceptNode(slug);
    if (!node) return;

    const totalConcepts = this.index.getConceptCount();
    // Skip if already linked and concept set hasn't changed
    if (
      node.relatedConceptsUpdatedAt > 0 &&
      node.conceptCountAtLastLinkUpdate === totalConcepts
    ) {
      return;
    }

    const allSlugs = this.index.getAllConceptSlugs().filter((s) => s !== slug);
    if (allSlugs.length === 0) return;

    // Build name→slug map for hallucination-resistant matching
    const knownSlugByName = new Map<string, string>();
    for (const s of allSlugs) {
      const n = this.index.getConceptNode(s);
      if (n) {
        knownSlugByName.set(n.displayName.toLowerCase(), s);
        knownSlugByName.set(s, s); // slug itself also matches
      }
    }

    const allDisplayNames = allSlugs
      .map((s) => this.index.getConceptNode(s)?.displayName)
      .filter((d): d is string => Boolean(d));

    let related: string[];
    try {
      related = await this.client.findRelatedConcepts(
        node.displayName,
        allDisplayNames,
        knownSlugByName,
        this.settings.maxRelatedConcepts,
      );
    } catch (err) {
      console.warn(`[vault-weaver] inter-concept linking failed for "${slug}":`, err);
      return;
    }

    this.index.setRelatedConcepts(slug, related);
    this.index.markInterConceptLinksUpdated(slug, totalConcepts);

    // Re-write the node file with updated Related Concepts section
    await this.writer.updateConceptNode(node, summary, this.settings.conceptNodeProperties);

    if (related.length > 0) {
      this.onActivity(`Linked "${slug}" → [${related.slice(0, 3).join(", ")}${related.length > 3 ? "…" : ""}]`);
    }
  }

  private async buildSnippets(filePaths: string[]): Promise<ConceptSnippet[]> {
    const snippets: ConceptSnippet[] = [];
    for (const path of filePaths) {
      const file = this.app.vault.getFileByPath(path);
      if (!(file instanceof TFile)) continue;
      try {
        const raw = await this.app.vault.cachedRead(file);
        const excerpt = stripFrontmatter(raw).slice(0, 400).trim();
        if (excerpt) snippets.push({ filePath: path, excerpt });
      } catch {
        // skip unreadable files silently
      }
    }
    return snippets;
  }

  // ── Bulk operations ────────────────────────────────────────────────────────

  async rebuildAll(): Promise<void> {
    new Notice("[Vault Weaver] Full rebuild started — all files will be reprocessed.");
    this.index.resetAllProcessedTimestamps();
    this.onActivity("Full rebuild triggered — all files queued for reprocessing");
    new Notice("[Vault Weaver] Index reset. Files will reprocess on the next ticks.");
  }
}

// ── Utilities ─────────────────────────────────────────────────────────────────

export function stripFrontmatter(content: string): string {
  return content.replace(/^---[\s\S]*?---\n?/, "").trim();
}

export function splitIntoChunks(
  content: string,
  chunkSize: number,
  overlap: number,
): string[] {
  if (content.length <= chunkSize) return [content];

  const safeOverlap = Math.min(overlap, Math.floor(chunkSize / 2));
  const step = chunkSize - safeOverlap;
  const chunks: string[] = [];

  for (let offset = 0; offset < content.length; offset += step) {
    chunks.push(content.slice(offset, offset + chunkSize));
    if (offset + chunkSize >= content.length) break;
  }

  return chunks;
}
