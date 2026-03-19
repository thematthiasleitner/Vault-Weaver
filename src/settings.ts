import {
  App,
  normalizePath,
  Plugin,
  PluginSettingTab,
  Setting,
  TextAreaComponent,
  TextComponent,
} from "obsidian";

// ── Concept node property ─────────────────────────────────────────────────────

export interface ConceptNodeProperty {
  key: string;
  value: string;
  enabled: boolean;
}

// ── Known model presets ───────────────────────────────────────────────────────

const MODEL_PRESETS: Array<{ value: string; label: string }> = [
  { value: "llama3.2:1b",  label: "llama3.2:1b — fastest, lowest CPU" },
  { value: "llama3.2",     label: "llama3.2 (3b) — balanced, default" },
  { value: "llama3.2:3b",  label: "llama3.2:3b — better quality" },
  { value: "llama3.1:8b",  label: "llama3.1:8b — best quality, high CPU" },
  { value: "mistral",      label: "mistral — alternative" },
  { value: "phi3",         label: "phi3 — very lightweight" },
  { value: "gemma2:2b",    label: "gemma2:2b — fast" },
  { value: "custom",       label: "Custom (type below)" },
];

const PROVIDER_PRESETS: Array<{ value: string; label: string; url: string }> = [
  { value: "ollama",  label: "Ollama (local)",   url: "http://localhost:11434/v1" },
  { value: "custom",  label: "Custom endpoint",  url: "" },
];

export function detectProvider(url: string): string {
  const match = PROVIDER_PRESETS.find((p) => p.url && url.startsWith(p.url));
  return match?.value ?? "custom";
}

export function detectModelPreset(model: string): string {
  return MODEL_PRESETS.find((m) => m.value === model && m.value !== "custom")
    ? model
    : "custom";
}

// ── Default prompts ───────────────────────────────────────────────────────────

export const DEFAULT_EXTRACTION_PROMPT =
`You are a knowledge management assistant. Extract key concepts from a markdown note.
Return ONLY a JSON array of lowercase strings, 2-4 words each.
Do not include proper nouns unless they are the central subject of the note.
Do not include meta-concepts like "markdown", "notes", "obsidian", "writing", or "document".
Return between 1 and {MAX} concepts.
Example output: ["machine learning", "gradient descent", "neural networks"]`;

export const DEFAULT_SUMMARY_PROMPT =
`You are a knowledge synthesis assistant.
Given a concept name and a set of excerpts from different notes in a personal knowledge vault,
write a single cohesive paragraph (3-6 sentences) summarizing how this concept appears and is used across those notes.
Be specific and grounded in the provided content. Do not invent information not present in the excerpts.`;

export const DEFAULT_INTER_CONCEPT_PROMPT =
`You are a knowledge graph assistant. Given a concept and a list of other concepts from a personal knowledge vault, identify which concepts are most semantically or thematically related to "{CONCEPT}".
Return ONLY a JSON array of exact strings copied from the provided list — do not invent new concept names.
Return between 1 and {MAX} items.

Available concepts:
{LIST}`;

// ── Settings interface ────────────────────────────────────────────────────────

export interface VaultWeaverSettings {
  enabled: boolean;
  pauseOnBattery: boolean;
  folders: string[];
  conceptsFolder: string;
  llmBaseUrl: string;
  modelName: string;
  processingIntervalSec: number;
  maxConceptsPerFile: number;
  minFilesForConcept: number;
  maxCharsPerFile: number;
  chunkOverlapChars: number;
  extractionSystemPrompt: string;
  summarySystemPrompt: string;
  enableInterConceptLinks: boolean;
  interConceptLinksPrompt: string;
  maxRelatedConcepts: number;
  conceptNodeProperties: ConceptNodeProperty[];
}

export const DEFAULT_SETTINGS: VaultWeaverSettings = {
  enabled: false,
  pauseOnBattery: true,
  folders: ["00 Inbox", "01 Daily", "02 Projects", "03 Areas", "04 Resources"],
  conceptsFolder: "_Concepts",
  llmBaseUrl: "http://localhost:11434/v1",
  modelName: "llama3.2",
  processingIntervalSec: 30,
  maxConceptsPerFile: 5,
  minFilesForConcept: 2,
  maxCharsPerFile: 8000,
  chunkOverlapChars: 200,
  extractionSystemPrompt: DEFAULT_EXTRACTION_PROMPT,
  summarySystemPrompt: DEFAULT_SUMMARY_PROMPT,
  enableInterConceptLinks: false,
  interConceptLinksPrompt: DEFAULT_INTER_CONCEPT_PROMPT,
  maxRelatedConcepts: 5,
  conceptNodeProperties: [
    { key: "tags",     value: "concept-node",  enabled: false },
    { key: "type",     value: "concept",       enabled: false },
    { key: "cssclass", value: "",              enabled: false },
    { key: "status",   value: "auto",          enabled: false },
  ],
};

// ── Settings tab ──────────────────────────────────────────────────────────────

type TabName = "General" | "LLM" | "Processing" | "Concepts";
const TAB_NAMES: TabName[] = ["General", "LLM", "Processing", "Concepts"];

export class VaultWeaverSettingTab extends PluginSettingTab {
  plugin: Plugin & {
    app: App;
    settings: VaultWeaverSettings;
    saveSettings(): Promise<void>;
  };

  private activeTab: TabName = "General";

  constructor(
    app: App,
    plugin: Plugin & {
      app: App;
      settings: VaultWeaverSettings;
      saveSettings(): Promise<void>;
    },
  ) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    this.injectCss();

    containerEl.createEl("h2", { text: "Vault Weaver" });

    // ── Tab bar ───────────────────────────────────────────────────────────────
    const tabBar = containerEl.createEl("div", { cls: "wv-tab-bar" });
    const panes = {} as Record<TabName, HTMLElement>;

    for (const name of TAB_NAMES) {
      const btn = tabBar.createEl("button", { text: name, cls: "wv-tab-btn" });
      const pane = containerEl.createEl("div", { cls: "wv-tab-pane" });
      panes[name] = pane;

      if (name === this.activeTab) {
        btn.addClass("active");
      } else {
        pane.style.display = "none";
      }

      btn.addEventListener("click", () => {
        this.activeTab = name;
        this.display();
      });
    }

    switch (this.activeTab) {
      case "General":    this.renderGeneralTab(panes["General"]); break;
      case "LLM":        this.renderLlmTab(panes["LLM"]); break;
      case "Processing": this.renderProcessingTab(panes["Processing"]); break;
      case "Concepts":   this.renderConceptsTab(panes["Concepts"]); break;
    }
  }

  // ── General tab ──────────────────────────────────────────────────────────────

  private renderGeneralTab(pane: HTMLElement): void {
    new Setting(pane)
      .setName("Enable background processing")
      .setDesc(
        "Start the slow-queue processor. The plugin picks one file per interval tick and sends it to the LLM.",
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.enabled).onChange(async (value) => {
          this.plugin.settings.enabled = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(pane)
      .setName("Pause on battery")
      .setDesc(
        "When the vault opens on battery power, processing starts paused. Click Resume in the status bar popover to override for the session. Also pauses automatically when the charger is unplugged.",
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.pauseOnBattery).onChange(async (value) => {
          this.plugin.settings.pauseOnBattery = value;
          await this.plugin.saveSettings();
        }),
      );
  }

  // ── LLM tab ──────────────────────────────────────────────────────────────────

  private renderLlmTab(pane: HTMLElement): void {
    // ── Ollama setup guide ────────────────────────────────────────────────────
    const infoBox = pane.createEl("div", { cls: "wv-info-box" });
    infoBox.createEl("strong", { text: "How to set up Ollama" });
    const steps = infoBox.createEl("ol");
    steps.style.cssText = "margin:6px 0 6px 18px;padding:0;";

    const li1 = steps.createEl("li");
    li1.appendText("Install from ");
    li1.createEl("a", { text: "https://ollama.com", href: "https://ollama.com" });
    li1.appendText(" — Ollama runs as a background service on macOS, Windows, and Linux.");

    const li2 = steps.createEl("li");
    li2.appendText("Pull a model using the ");
    li2.createEl("strong", { text: "Pull Model Command" });
    li2.appendText(" section below.");

    const li3 = steps.createEl("li");
    li3.appendText("Verify Ollama is running: open ");
    li3.createEl("a", { text: "http://localhost:11434", href: "http://localhost:11434" });
    li3.appendText(" in your browser — it should say \"Ollama is running\".");

    steps.createEl("li", {
      text: "Select your model below and enable processing in the General tab.",
    });

    const tip = infoBox.createEl("p");
    tip.style.cssText = "margin:8px 0 0;";
    tip.createEl("strong", { text: "Tip: " });
    tip.appendText(
      "Use the command palette \u2192 \"Weaver: Stop Ollama\" to free CPU when not needed, or \"Weaver: Ensure Ollama is running\" to start it only if offline.",
    );

    // ── Provider ──────────────────────────────────────────────────────────────
    let urlTextInput: TextComponent;

    new Setting(pane)
      .setName("Provider")
      .setDesc("Choose your local LLM server. Selecting Ollama fills the base URL automatically.")
      .addDropdown((dd) => {
        PROVIDER_PRESETS.forEach((p) => dd.addOption(p.value, p.label));
        dd.setValue(detectProvider(this.plugin.settings.llmBaseUrl));
        dd.onChange(async (value) => {
          const preset = PROVIDER_PRESETS.find((p) => p.value === value);
          if (preset && preset.url) {
            this.plugin.settings.llmBaseUrl = preset.url;
            urlTextInput?.setValue(preset.url);
            await this.plugin.saveSettings();
          }
        });
      });

    new Setting(pane)
      .setName("Base URL")
      .setDesc(
        "OpenAI-compatible API endpoint. Change only if using a non-standard port or a remote instance.",
      )
      .addText((text) => {
        urlTextInput = text;
        text
          .setPlaceholder("http://localhost:11434/v1")
          .setValue(this.plugin.settings.llmBaseUrl)
          .onChange(async (value) => {
            this.plugin.settings.llmBaseUrl = value.trim().replace(/\/+$/, "");
            await this.plugin.saveSettings();
          });
      });

    // ── Model ─────────────────────────────────────────────────────────────────
    let pullCmdCode: HTMLElement | undefined;
    let modelTextInput: TextComponent;

    new Setting(pane)
      .setName("Model")
      .setDesc(
        "Select a preset or type any model name Ollama has downloaded. Lighter models use less CPU; heavier models produce richer concepts.",
      )
      .addDropdown((dd) => {
        MODEL_PRESETS.forEach((m) => dd.addOption(m.value, m.label));
        dd.setValue(detectModelPreset(this.plugin.settings.modelName));
        dd.onChange(async (value) => {
          if (value !== "custom") {
            this.plugin.settings.modelName = value;
            modelTextInput?.setValue(value);
            if (pullCmdCode) pullCmdCode.textContent = `ollama pull ${value}`;
            await this.plugin.saveSettings();
          }
        });
      })
      .addText((text) => {
        modelTextInput = text;
        text
          .setPlaceholder("llama3.2")
          .setValue(this.plugin.settings.modelName)
          .onChange(async (value) => {
            const trimmed = value.trim();
            this.plugin.settings.modelName = trimmed;
            if (pullCmdCode) pullCmdCode.textContent = `ollama pull ${trimmed || "llama3.2"}`;
            await this.plugin.saveSettings();
          });
        text.inputEl.style.width = "140px";
      });

    // ── Pull Model Command sub-section ────────────────────────────────────────
    pane.createEl("h4", { text: "Pull Model Command", cls: "wv-subsection-heading" });

    const cmdSetting = new Setting(pane)
      .setDesc("Run this in a terminal to download the selected model. Only needed once per model.")
      .addButton((btn) => {
        btn.setButtonText("Copy").onClick(() => {
          const cmd = `ollama pull ${this.plugin.settings.modelName}`;
          navigator.clipboard.writeText(cmd).then(() => {
            btn.setButtonText("Copied");
            setTimeout(() => btn.setButtonText("Copy"), 2000);
          });
        });
      });

    pullCmdCode = cmdSetting.descEl.createEl("code");
    pullCmdCode.textContent = `ollama pull ${this.plugin.settings.modelName}`;
    pullCmdCode.style.cssText =
      "display:block;margin-top:6px;padding:4px 10px;" +
      "background:var(--background-primary-alt);border-radius:4px;" +
      "font-family:var(--font-monospace);font-size:0.9em;";
  }

  // ── Processing tab ───────────────────────────────────────────────────────────

  private renderProcessingTab(pane: HTMLElement): void {
    new Setting(pane)
      .setName("Processing interval (seconds)")
      .setDesc(
        "Seconds between each file tick. Higher = less CPU pressure. At 30 s, a 100-file vault takes ~50 min to fully index. Minimum: 10.",
      )
      .addText((text) =>
        text
          .setPlaceholder("30")
          .setValue(String(this.plugin.settings.processingIntervalSec))
          .onChange(async (value) => {
            const n = parseInt(value, 10);
            if (!isNaN(n) && n >= 10) {
              this.plugin.settings.processingIntervalSec = n;
              await this.plugin.saveSettings();
            }
          }),
      );

    new Setting(pane)
      .setName("Max characters per chunk")
      .setDesc(
        "Files are split into chunks of this size before being sent to the LLM. ~8,000 chars ≈ 2,000 tokens — safe for most local models.",
      )
      .addText((text) =>
        text
          .setPlaceholder("8000")
          .setValue(String(this.plugin.settings.maxCharsPerFile))
          .onChange(async (value) => {
            const n = parseInt(value, 10);
            if (!isNaN(n) && n >= 500) {
              this.plugin.settings.maxCharsPerFile = n;
              await this.plugin.saveSettings();
            }
          }),
      );

    new Setting(pane)
      .setName("Chunk overlap (characters)")
      .setDesc(
        "Characters repeated at the start of each new chunk to avoid missing concepts that straddle a boundary. Default: 200.",
      )
      .addText((text) =>
        text
          .setPlaceholder("200")
          .setValue(String(this.plugin.settings.chunkOverlapChars))
          .onChange(async (value) => {
            const n = parseInt(value, 10);
            if (!isNaN(n) && n >= 0 && n <= 1000) {
              this.plugin.settings.chunkOverlapChars = n;
              await this.plugin.saveSettings();
            }
          }),
      );

    new Setting(pane)
      .setName("Max concepts per file chunk")
      .setDesc(
        "Maximum concepts the LLM may return per chunk. Total is capped at 2x this value for multi-chunk files.",
      )
      .addText((text) =>
        text
          .setPlaceholder("5")
          .setValue(String(this.plugin.settings.maxConceptsPerFile))
          .onChange(async (value) => {
            const n = parseInt(value, 10);
            if (!isNaN(n) && n >= 1 && n <= 20) {
              this.plugin.settings.maxConceptsPerFile = n;
              await this.plugin.saveSettings();
            }
          }),
      );

    new Setting(pane)
      .setName("Minimum files per concept node")
      .setDesc(
        "A concept node is only created once at least this many files share the concept. Prevents one-off mentions from generating nodes.",
      )
      .addText((text) =>
        text
          .setPlaceholder("2")
          .setValue(String(this.plugin.settings.minFilesForConcept))
          .onChange(async (value) => {
            const n = parseInt(value, 10);
            if (!isNaN(n) && n >= 2) {
              this.plugin.settings.minFilesForConcept = n;
              await this.plugin.saveSettings();
            }
          }),
      );

    pane.createEl("h4", { text: "Folders", cls: "wv-subsection-heading" });

    new Setting(pane)
      .setName("Source folders")
      .setDesc(
        "One vault-relative folder path per line. Only files inside these folders are processed. The concepts folder is always excluded.",
      )
      .addTextArea((area: TextAreaComponent) => {
        area
          .setPlaceholder("00 Inbox\n01 Daily\n02 Projects")
          .setValue(this.plugin.settings.folders.join("\n"))
          .onChange(async (value) => {
            this.plugin.settings.folders = value
              .split("\n")
              .map((f) => f.trim())
              .filter(Boolean);
            await this.plugin.saveSettings();
          });
        area.inputEl.rows = 6;
        area.inputEl.style.width = "100%";
      });

    new Setting(pane)
      .setName("Concepts folder")
      .setDesc(
        "Vault folder where concept node files are written. Excluded from source processing. Created automatically if absent.",
      )
      .addText((text) =>
        text
          .setPlaceholder("_Concepts")
          .setValue(this.plugin.settings.conceptsFolder)
          .onChange(async (value) => {
            this.plugin.settings.conceptsFolder = value.trim();
            await this.plugin.saveSettings();
            this.display(); // re-render to refresh advisory
          }),
      );

    // Existing-files advisory
    this.renderConceptsFolderAdvisory(pane);

    // ── Concept Extraction Prompt ─────────────────────────────────────────────
    this.renderPromptSetting(
      pane,
      "Concept Extraction Prompt",
      "Sent when extracting concepts from a file chunk. Must return a JSON array of strings. {MAX} is replaced at runtime with the max-concepts-per-chunk value.",
      () => this.plugin.settings.extractionSystemPrompt,
      (v) => { this.plugin.settings.extractionSystemPrompt = v; },
      DEFAULT_EXTRACTION_PROMPT,
    );
  }

  // ── Concepts tab ─────────────────────────────────────────────────────────────

  private renderConceptsTab(pane: HTMLElement): void {
    // ── Inter-Concept Linking ──────────────────────────────────────────────────
    pane.createEl("h4", { text: "Inter-Concept Linking", cls: "wv-subsection-heading" });

    new Setting(pane)
      .setName("Enable inter-concept linking")
      .setDesc(
        "Each concept node update includes an extra LLM call to find related concept nodes, then adds a \"Related Concepts\" wikilink section. Off by default — adds ~1 LLM call per concept node update.",
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableInterConceptLinks)
          .onChange(async (value) => {
            this.plugin.settings.enableInterConceptLinks = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(pane)
      .setName("Max related concepts per node")
      .setDesc(
        "Maximum number of related concept links to add to each concept node's \"Related Concepts\" section.",
      )
      .addText((text) =>
        text
          .setPlaceholder("5")
          .setValue(String(this.plugin.settings.maxRelatedConcepts))
          .onChange(async (value) => {
            const n = parseInt(value, 10);
            if (!isNaN(n) && n >= 1 && n <= 20) {
              this.plugin.settings.maxRelatedConcepts = n;
              await this.plugin.saveSettings();
            }
          }),
      );

    // ── Inter-Concept Linking Prompt ───────────────────────────────────────────
    this.renderPromptSetting(
      pane,
      "Inter-Concept Linking Prompt",
      "Sent when finding related concept nodes. Use {CONCEPT} for the concept name, {LIST} for the list of all other concepts, {MAX} for the limit. Must return a JSON array of exact concept names.",
      () => this.plugin.settings.interConceptLinksPrompt,
      (v) => { this.plugin.settings.interConceptLinksPrompt = v; },
      DEFAULT_INTER_CONCEPT_PROMPT,
    );

    // ── Concept Node Properties ────────────────────────────────────────────────
    pane.createEl("h4", { text: "Concept Node Properties", cls: "wv-subsection-heading" });

    pane.createEl("p", {
      cls: "wv-muted-desc",
      text: "These YAML properties are added to every concept node's frontmatter. Enable the ones you want and set their values.",
    });

    const propList = pane.createEl("div", { cls: "wv-prop-list" });
    this.plugin.settings.conceptNodeProperties.forEach((prop, idx) =>
      this.renderPropertyRow(propList, prop, idx),
    );

    const addBtn = pane.createEl("button", { text: "+ Add property", cls: "wv-prop-add-btn" });
    addBtn.addEventListener("click", async () => {
      this.plugin.settings.conceptNodeProperties.push({ key: "", value: "", enabled: true });
      await this.plugin.saveSettings();
      this.display();
    });

    // ── Properties examples ────────────────────────────────────────────────────
    this.renderPropertiesExamples(pane);

    // ── Concept Summary Prompt ─────────────────────────────────────────────────
    this.renderPromptSetting(
      pane,
      "Concept Summary Prompt",
      "Sent when generating the synthesis paragraph for a concept node. The user message includes the concept name and excerpts from all related files.",
      () => this.plugin.settings.summarySystemPrompt,
      (v) => { this.plugin.settings.summarySystemPrompt = v; },
      DEFAULT_SUMMARY_PROMPT,
    );
  }

  // ── Concepts folder advisory ──────────────────────────────────────────────────

  private renderConceptsFolderAdvisory(pane: HTMLElement): void {
    const folderPath = normalizePath(this.plugin.app.vault.getRoot().path === "/"
      ? this.plugin.settings.conceptsFolder
      : this.plugin.settings.conceptsFolder);
    const normalized = normalizePath(this.plugin.settings.conceptsFolder);
    const existingMd = this.plugin.app.vault
      .getMarkdownFiles()
      .filter((f) => f.path.startsWith(normalized + "/"));

    if (existingMd.length === 0) return;

    const box = pane.createEl("div", { cls: "wv-advisory-box" });
    box.createEl("strong", {
      text: `${existingMd.length} existing file(s) found in "${normalized}".`,
    });
    box.createEl("p", {
      text:
        "Vault Weaver will overwrite any file whose slug matches a concept it generates. " +
        "Files with non-matching names are left untouched.",
    });

    const ul = box.createEl("ul");
    ul.createEl("li", {
      text: "Keep as-is — Weaver overwrites matching slugs on the next processing cycle. Non-Weaver files are safe.",
    });
    ul.createEl("li", {
      text: "Clear manually — delete files you no longer want before enabling processing.",
    });
    ul.createEl("li", {
      text: "Choose a different folder — enter a new path above to start fresh without touching existing files.",
    });

    const clearBtn = pane.createEl("button", {
      text: `Clear all ${existingMd.length} file(s) in this folder`,
      cls: "wv-danger-btn",
    });
    clearBtn.addEventListener("click", async () => {
      const confirmed = confirm(
        `Move ${existingMd.length} file(s) from "${normalized}" to trash? This cannot be easily undone.`,
      );
      if (!confirmed) return;
      for (const f of existingMd) await this.plugin.app.vault.trash(f, true);
      this.display();
    });
  }

  // ── Properties examples ───────────────────────────────────────────────────────

  private renderPropertiesExamples(pane: HTMLElement): void {
    const details = pane.createEl("details", { cls: "wv-examples-details" });
    const summary = details.createEl("summary", { cls: "wv-examples-summary" });
    summary.setText("Property examples and Dataview ideas");

    const inner = details.createEl("div", { cls: "wv-examples-inner" });

    const rows: Array<[string, string, string]> = [
      ["tags",      "concept-node",  "Groups all concept nodes under a shared tag. Query: FROM #concept-node"],
      ["type",      "concept",       "Used in Dataview: TABLE concept, file_count WHERE type = \"concept\""],
      ["cssclass",  "concept-node",  "Applies a CSS snippet class to the note view (requires Obsidian snippets)."],
      ["status",    "auto",          "Track review state. Query: WHERE status != \"reviewed\" SORT file_count DESC"],
      ["status",    "reviewed",      "Mark a concept node as manually reviewed after checking it."],
      ["aliases",   "[]",            "Add search aliases. Obsidian Quick Switcher will find the note by alias."],
      ["moc",       "",              "Empty value marks this as a Map of Content node — useful with Canvas."],
      ["source",    "vault-weaver",  "Mark the generator for filtering: WHERE source = \"vault-weaver\""],
    ];

    const table = inner.createEl("table", { cls: "wv-examples-table" });
    const thead = table.createEl("thead");
    const hrow = thead.createEl("tr");
    for (const h of ["Key", "Example value", "Use"]) {
      hrow.createEl("th", { text: h });
    }
    const tbody = table.createEl("tbody");
    for (const [key, val, desc] of rows) {
      const tr = tbody.createEl("tr");
      tr.createEl("td").createEl("code", { text: key });
      tr.createEl("td").createEl("code", { text: val || "(blank)" });
      tr.createEl("td", { text: desc });
    }

    const tip = inner.createEl("p", { cls: "wv-examples-tip" });
    tip.createEl("strong", { text: "Dataview query example — " });
    tip.appendText("paste into a note to list all concept nodes ordered by file count:");
    const dv = inner.createEl("pre", { cls: "wv-examples-code" });
    dv.createEl("code", {
      text:
        "```dataview\n" +
        `TABLE concept, file_count, status\n` +
        `FROM "_Concepts"\n` +
        `WHERE type = "concept"\n` +
        `SORT file_count DESC\n` +
        "```",
    });
  }

  // ── Prompt setting helper ─────────────────────────────────────────────────────

  private renderPromptSetting(
    pane: HTMLElement,
    heading: string,
    desc: string,
    getValue: () => string,
    setValue: (v: string) => void,
    defaultValue: string,
  ): void {
    pane.createEl("h4", { text: heading, cls: "wv-subsection-heading" });

    new Setting(pane)
      .setDesc(desc)
      .addButton((btn) =>
        btn
          .setButtonText("Reset to default")
          .setWarning()
          .onClick(async () => {
            setValue(defaultValue);
            await this.plugin.saveSettings();
            this.display();
          }),
      );

    const area = pane.createEl("textarea");
    stylePromptArea(area);
    area.value = getValue();
    area.addEventListener("change", async () => {
      setValue(area.value);
      await this.plugin.saveSettings();
    });
  }

  // ── Property row helper ───────────────────────────────────────────────────────

  private renderPropertyRow(
    container: HTMLElement,
    prop: ConceptNodeProperty,
    idx: number,
  ): void {
    const row = container.createEl("div", { cls: "wv-prop-row" });

    const toggle = row.createEl("input");
    toggle.type = "checkbox";
    toggle.checked = prop.enabled;
    toggle.className = "wv-prop-toggle";
    toggle.addEventListener("change", async () => {
      this.plugin.settings.conceptNodeProperties[idx].enabled = toggle.checked;
      await this.plugin.saveSettings();
    });

    const keyInput = row.createEl("input");
    keyInput.type = "text";
    keyInput.value = prop.key;
    keyInput.placeholder = "key";
    keyInput.className = "wv-prop-key";
    keyInput.addEventListener("change", async () => {
      this.plugin.settings.conceptNodeProperties[idx].key = keyInput.value.trim();
      await this.plugin.saveSettings();
    });

    row.createEl("span", { text: ":", cls: "wv-prop-sep" });

    const valInput = row.createEl("input");
    valInput.type = "text";
    valInput.value = prop.value;
    valInput.placeholder = "value";
    valInput.className = "wv-prop-val";
    valInput.addEventListener("change", async () => {
      this.plugin.settings.conceptNodeProperties[idx].value = valInput.value;
      await this.plugin.saveSettings();
    });

    const removeBtn = row.createEl("button", { text: "x", cls: "wv-prop-remove" });
    removeBtn.addEventListener("click", async () => {
      this.plugin.settings.conceptNodeProperties.splice(idx, 1);
      await this.plugin.saveSettings();
      this.display();
    });
  }

  // ── CSS injection ─────────────────────────────────────────────────────────────

  private injectCss(): void {
    if (document.getElementById("wv-settings-css")) return;
    const style = document.head.createEl("style");
    style.id = "wv-settings-css";
    style.textContent = `
      .wv-tab-bar {
        display: flex; gap: 4px;
        margin-bottom: 16px;
        border-bottom: 1px solid var(--background-modifier-border);
        padding-bottom: 8px;
      }
      .wv-tab-btn {
        background: none; border: none; cursor: pointer;
        padding: 4px 14px; border-radius: 4px;
        color: var(--text-muted); font-size: var(--font-ui-small);
      }
      .wv-tab-btn:hover { background: var(--background-secondary); color: var(--text-normal); }
      .wv-tab-btn.active { background: var(--interactive-accent); color: var(--text-on-accent); }

      .wv-subsection-heading {
        margin: 20px 0 8px;
        font-size: var(--font-ui-medium);
        color: var(--text-normal);
        border-bottom: 1px solid var(--background-modifier-border);
        padding-bottom: 4px;
      }

      .wv-info-box {
        background: var(--background-secondary); border-radius: 6px;
        padding: 12px 16px; margin-bottom: 16px;
        font-size: 0.9em; line-height: 1.6;
      }

      .wv-muted-desc {
        color: var(--text-muted); font-size: 0.9em; margin-bottom: 12px;
      }

      .wv-prop-list { margin-bottom: 10px; }
      .wv-prop-row {
        display: flex; align-items: center; gap: 8px;
        padding: 5px 0;
        border-bottom: 1px solid var(--background-modifier-border-hover);
      }
      .wv-prop-toggle { flex-shrink: 0; cursor: pointer; width: 16px; height: 16px; }
      .wv-prop-key {
        width: 100px; flex-shrink: 0;
        background: var(--background-primary);
        border: 1px solid var(--background-modifier-border);
        border-radius: 4px; padding: 3px 6px;
        color: var(--text-normal); font-family: var(--font-monospace); font-size: 0.85em;
      }
      .wv-prop-sep { color: var(--text-muted); flex-shrink: 0; }
      .wv-prop-val {
        flex: 1; min-width: 0;
        background: var(--background-primary);
        border: 1px solid var(--background-modifier-border);
        border-radius: 4px; padding: 3px 6px;
        color: var(--text-normal); font-family: var(--font-monospace); font-size: 0.85em;
      }
      .wv-prop-key:focus, .wv-prop-val:focus {
        outline: none; border-color: var(--interactive-accent);
      }
      .wv-prop-remove {
        background: none; border: none; cursor: pointer;
        color: var(--text-muted); font-size: 16px; line-height: 1; padding: 0 4px;
        flex-shrink: 0;
      }
      .wv-prop-remove:hover { color: var(--text-error); }
      .wv-prop-add-btn {
        margin-top: 8px;
        background: var(--interactive-normal);
        border: 1px solid var(--background-modifier-border);
        border-radius: 4px; padding: 4px 12px; cursor: pointer;
        color: var(--text-normal); font-size: var(--font-ui-small);
      }
      .wv-prop-add-btn:hover { background: var(--interactive-hover); }

      .wv-advisory-box {
        background: var(--background-warning, rgba(255,200,0,0.08));
        border: 1px solid var(--text-warning, #e0a84b);
        border-radius: 6px; padding: 10px 14px; margin-top: 8px; font-size: 0.9em;
      }
      .wv-advisory-box ul { margin: 6px 0 6px 18px; padding: 0; }
      .wv-advisory-box p { margin: 4px 0; }
      .wv-danger-btn {
        background: none;
        border: 1px solid var(--text-error);
        border-radius: 4px; padding: 4px 10px; cursor: pointer;
        color: var(--text-error); margin-top: 8px; font-size: var(--font-ui-small);
        display: block;
      }
      .wv-danger-btn:hover { background: var(--text-error); color: #fff; }

      .wv-examples-details { margin-top: 14px; }
      .wv-examples-summary {
        cursor: pointer; color: var(--text-muted);
        font-size: var(--font-ui-small); user-select: none;
        padding: 4px 0;
      }
      .wv-examples-summary:hover { color: var(--text-normal); }
      .wv-examples-inner { margin-top: 10px; }
      .wv-examples-table {
        width: 100%; border-collapse: collapse;
        font-size: 0.85em; margin-bottom: 10px;
      }
      .wv-examples-table th {
        text-align: left; padding: 4px 8px;
        background: var(--background-secondary);
        border-bottom: 1px solid var(--background-modifier-border);
        color: var(--text-muted); font-weight: 600;
      }
      .wv-examples-table td {
        padding: 4px 8px;
        border-bottom: 1px solid var(--background-modifier-border-hover);
        vertical-align: top;
      }
      .wv-examples-table td:last-child { color: var(--text-muted); }
      .wv-examples-tip { font-size: 0.85em; color: var(--text-muted); margin: 6px 0 4px; }
      .wv-examples-code {
        background: var(--background-primary-alt);
        border-radius: 4px; padding: 8px 10px;
        font-size: 0.82em; overflow-x: auto;
        white-space: pre;
      }
      .wv-examples-code code { font-family: var(--font-monospace); }
    `;
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function stylePromptArea(el: HTMLTextAreaElement): void {
  el.rows = 8;
  el.style.cssText =
    "width:100%;font-family:var(--font-monospace);font-size:0.85em;margin-bottom:16px;resize:vertical;";
}

/** Serialise enabled ConceptNodeProperty[] to YAML lines for frontmatter injection. */
export function serializeProperties(props: ConceptNodeProperty[]): string[] {
  return props
    .filter((p) => p.enabled && p.key.trim())
    .map((p) => `${p.key.trim()}: ${p.value}`);
}
