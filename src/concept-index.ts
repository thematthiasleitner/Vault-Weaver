import { Plugin } from "obsidian";

export interface FileEntry {
  path: string;
  mtime: number;        // TFile.stat.mtime at time of last processing
  processedAt: number;  // Date.now() when LLM call succeeded
  concepts: string[];   // slugified concept names extracted from this file
}

export interface ConceptNode {
  slug: string;
  displayName: string;
  filePaths: string[];
  summaryUpdatedAt: number;
  relatedConcepts: string[];           // slugs of related concept nodes
  relatedConceptsUpdatedAt: number;    // Date.now() of last inter-link LLM call
  conceptCountAtLastLinkUpdate: number; // total concept count when links were last computed
}

export interface ConceptIndexData {
  version: number;
  fileEntries: Record<string, FileEntry>;
  conceptNodes: Record<string, ConceptNode>;
}

export class ConceptIndex {
  private data: ConceptIndexData = { version: 1, fileEntries: {}, conceptNodes: {} };

  constructor(private readonly plugin: Plugin) {}

  async load(): Promise<void> {
    try {
      const raw = await this.plugin.loadData();
      const stored = raw?.index as Partial<ConceptIndexData> | undefined;
      const rawNodes = (stored?.conceptNodes ?? {}) as Record<string, Partial<ConceptNode>>;

      // Migrate: fill in fields added after initial release
      const migratedNodes: Record<string, ConceptNode> = {};
      for (const [slug, n] of Object.entries(rawNodes)) {
        migratedNodes[slug] = {
          slug: n.slug ?? slug,
          displayName: n.displayName ?? slug,
          filePaths: n.filePaths ?? [],
          summaryUpdatedAt: n.summaryUpdatedAt ?? 0,
          relatedConcepts: n.relatedConcepts ?? [],
          relatedConceptsUpdatedAt: n.relatedConceptsUpdatedAt ?? 0,
          conceptCountAtLastLinkUpdate: n.conceptCountAtLastLinkUpdate ?? 0,
        };
      }

      this.data = {
        version: 1,
        fileEntries: stored?.fileEntries ?? {},
        conceptNodes: migratedNodes,
      };
    } catch {
      this.data = { version: 1, fileEntries: {}, conceptNodes: {} };
    }
  }

  async save(settings: unknown): Promise<void> {
    const existing = (await this.plugin.loadData()) ?? {};
    await this.plugin.saveData({ ...existing, settings, index: this.data });
  }

  // ── Dirty detection ───────────────────────────────────────────────────────

  isFileDirty(path: string, currentMtime: number): boolean {
    const entry = this.data.fileEntries[path];
    return !entry || entry.mtime < currentMtime;
  }

  // ── File entries ──────────────────────────────────────────────────────────

  getFileEntry(path: string): FileEntry | undefined {
    return this.data.fileEntries[path];
  }

  updateFileEntry(path: string, mtime: number, concepts: string[]): void {
    this.data.fileEntries[path] = { path, mtime, processedAt: Date.now(), concepts };
  }

  getAllFilePaths(): string[] {
    return Object.keys(this.data.fileEntries);
  }

  getStalestFilePath(paths: string[]): string | null {
    let stalest: FileEntry | null = null;
    for (const p of paths) {
      const entry = this.data.fileEntries[p];
      if (!entry) return p;
      if (!stalest || entry.processedAt < stalest.processedAt) {
        stalest = entry;
      }
    }
    return stalest?.path ?? null;
  }

  getLatestProcessedAtForFiles(filePaths: string[]): number {
    let latest = 0;
    for (const p of filePaths) {
      const entry = this.data.fileEntries[p];
      if (entry && entry.processedAt > latest) {
        latest = entry.processedAt;
      }
    }
    return latest;
  }

  resetAllProcessedTimestamps(): void {
    for (const entry of Object.values(this.data.fileEntries)) {
      entry.processedAt = 0;
    }
  }

  // ── Concept nodes ─────────────────────────────────────────────────────────

  getConceptNode(slug: string): ConceptNode | undefined {
    return this.data.conceptNodes[slug];
  }

  getAllConceptNodes(): ConceptNode[] {
    return Object.values(this.data.conceptNodes);
  }

  getAllConceptSlugs(): string[] {
    return Object.keys(this.data.conceptNodes);
  }

  getConceptCount(): number {
    return Object.keys(this.data.conceptNodes).length;
  }

  addFileToConcept(slug: string, displayName: string, filePath: string): void {
    if (!this.data.conceptNodes[slug]) {
      this.data.conceptNodes[slug] = {
        slug,
        displayName,
        filePaths: [],
        summaryUpdatedAt: 0,
        relatedConcepts: [],
        relatedConceptsUpdatedAt: 0,
        conceptCountAtLastLinkUpdate: 0,
      };
    }
    const node = this.data.conceptNodes[slug];
    if (!node.filePaths.includes(filePath)) {
      node.filePaths.push(filePath);
    }
  }

  removeFileFromConcept(slug: string, filePath: string): void {
    const node = this.data.conceptNodes[slug];
    if (!node) return;
    node.filePaths = node.filePaths.filter((p) => p !== filePath);
    if (node.filePaths.length === 0) {
      delete this.data.conceptNodes[slug];
    }
  }

  markNodeUpdated(slug: string): void {
    const node = this.data.conceptNodes[slug];
    if (node) node.summaryUpdatedAt = Date.now();
  }

  setRelatedConcepts(slug: string, related: string[]): void {
    const node = this.data.conceptNodes[slug];
    if (node) node.relatedConcepts = related;
  }

  markInterConceptLinksUpdated(slug: string, totalConceptCount: number): void {
    const node = this.data.conceptNodes[slug];
    if (node) {
      node.relatedConceptsUpdatedAt = Date.now();
      node.conceptCountAtLastLinkUpdate = totalConceptCount;
    }
  }

  clearIndex(): void {
    this.data = { version: 1, fileEntries: {}, conceptNodes: {} };
  }

  getStats(): { fileCount: number; conceptCount: number } {
    return {
      fileCount: Object.keys(this.data.fileEntries).length,
      conceptCount: Object.keys(this.data.conceptNodes).length,
    };
  }
}

// ── Utilities ─────────────────────────────────────────────────────────────────

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}
