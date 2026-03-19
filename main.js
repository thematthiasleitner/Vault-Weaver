/* eslint-disable */
module.exports = require('obsidian');

"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => VaultWeaverPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian6 = require("obsidian");

// src/settings.ts
var import_obsidian = require("obsidian");
var MODEL_PRESETS = [
  { value: "llama3.2:1b", label: "llama3.2:1b \u2014 fastest, lowest CPU" },
  { value: "llama3.2", label: "llama3.2 (3b) \u2014 balanced, default" },
  { value: "llama3.2:3b", label: "llama3.2:3b \u2014 better quality" },
  { value: "llama3.1:8b", label: "llama3.1:8b \u2014 best quality, high CPU" },
  { value: "mistral", label: "mistral \u2014 alternative" },
  { value: "phi3", label: "phi3 \u2014 very lightweight" },
  { value: "gemma2:2b", label: "gemma2:2b \u2014 fast" },
  { value: "custom", label: "Custom (type below)" }
];
var PROVIDER_PRESETS = [
  { value: "ollama", label: "Ollama (local)", url: "http://localhost:11434/v1" },
  { value: "custom", label: "Custom endpoint", url: "" }
];
function detectProvider(url) {
  var _a;
  const match = PROVIDER_PRESETS.find((p) => p.url && url.startsWith(p.url));
  return (_a = match == null ? void 0 : match.value) != null ? _a : "custom";
}
function detectModelPreset(model) {
  return MODEL_PRESETS.find((m) => m.value === model && m.value !== "custom") ? model : "custom";
}
var DEFAULT_EXTRACTION_PROMPT = `You are a knowledge management assistant. Extract key concepts from a markdown note.
Return ONLY a JSON array of lowercase strings, 2-4 words each.
Do not include proper nouns unless they are the central subject of the note.
Do not include meta-concepts like "markdown", "notes", "obsidian", "writing", or "document".
Return between 1 and {MAX} concepts.
Example output: ["machine learning", "gradient descent", "neural networks"]`;
var DEFAULT_SUMMARY_PROMPT = `You are a knowledge synthesis assistant.
Given a concept name and a set of excerpts from different notes in a personal knowledge vault,
write a single cohesive paragraph (3-6 sentences) summarizing how this concept appears and is used across those notes.
Be specific and grounded in the provided content. Do not invent information not present in the excerpts.`;
var DEFAULT_INTER_CONCEPT_PROMPT = `You are a knowledge graph assistant. Given a concept and a list of other concepts from a personal knowledge vault, identify which concepts are most semantically or thematically related to "{CONCEPT}".
Return ONLY a JSON array of exact strings copied from the provided list \u2014 do not invent new concept names.
Return between 1 and {MAX} items.

Available concepts:
{LIST}`;
var DEFAULT_SETTINGS = {
  enabled: false,
  pauseOnBattery: true,
  folders: ["00 Inbox", "01 Daily", "02 Projects", "03 Areas", "04 Resources"],
  conceptsFolder: "_Concepts",
  llmBaseUrl: "http://localhost:11434/v1",
  modelName: "llama3.2",
  processingIntervalSec: 30,
  maxConceptsPerFile: 5,
  minFilesForConcept: 2,
  maxCharsPerFile: 8e3,
  chunkOverlapChars: 200,
  extractionSystemPrompt: DEFAULT_EXTRACTION_PROMPT,
  summarySystemPrompt: DEFAULT_SUMMARY_PROMPT,
  enableInterConceptLinks: false,
  interConceptLinksPrompt: DEFAULT_INTER_CONCEPT_PROMPT,
  maxRelatedConcepts: 5,
  conceptNodeProperties: [
    { key: "tags", value: "concept-node", enabled: false },
    { key: "type", value: "concept", enabled: false },
    { key: "cssclass", value: "", enabled: false },
    { key: "status", value: "auto", enabled: false }
  ]
};
var TAB_NAMES = ["General", "LLM", "Processing", "Concepts"];
var VaultWeaverSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.activeTab = "General";
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    this.injectCss();
    containerEl.createEl("h2", { text: "Vault Weaver" });
    const tabBar = containerEl.createEl("div", { cls: "wv-tab-bar" });
    const panes = {};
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
      case "General":
        this.renderGeneralTab(panes["General"]);
        break;
      case "LLM":
        this.renderLlmTab(panes["LLM"]);
        break;
      case "Processing":
        this.renderProcessingTab(panes["Processing"]);
        break;
      case "Concepts":
        this.renderConceptsTab(panes["Concepts"]);
        break;
    }
  }
  // ── General tab ──────────────────────────────────────────────────────────────
  renderGeneralTab(pane) {
    new import_obsidian.Setting(pane).setName("Enable background processing").setDesc(
      "Start the slow-queue processor. The plugin picks one file per interval tick and sends it to the LLM."
    ).addToggle(
      (toggle) => toggle.setValue(this.plugin.settings.enabled).onChange(async (value) => {
        this.plugin.settings.enabled = value;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(pane).setName("Pause on battery").setDesc(
      "When the vault opens on battery power, processing starts paused. Click Resume in the status bar popover to override for the session. Also pauses automatically when the charger is unplugged."
    ).addToggle(
      (toggle) => toggle.setValue(this.plugin.settings.pauseOnBattery).onChange(async (value) => {
        this.plugin.settings.pauseOnBattery = value;
        await this.plugin.saveSettings();
      })
    );
  }
  // ── LLM tab ──────────────────────────────────────────────────────────────────
  renderLlmTab(pane) {
    const infoBox = pane.createEl("div", { cls: "wv-info-box" });
    infoBox.createEl("strong", { text: "How to set up Ollama" });
    const steps = infoBox.createEl("ol");
    steps.style.cssText = "margin:6px 0 6px 18px;padding:0;";
    const li1 = steps.createEl("li");
    li1.appendText("Install from ");
    li1.createEl("a", { text: "https://ollama.com", href: "https://ollama.com" });
    li1.appendText(" \u2014 Ollama runs as a background service on macOS, Windows, and Linux.");
    const li2 = steps.createEl("li");
    li2.appendText("Pull a model using the ");
    li2.createEl("strong", { text: "Pull Model Command" });
    li2.appendText(" section below.");
    const li3 = steps.createEl("li");
    li3.appendText("Verify Ollama is running: open ");
    li3.createEl("a", { text: "http://localhost:11434", href: "http://localhost:11434" });
    li3.appendText(' in your browser \u2014 it should say "Ollama is running".');
    steps.createEl("li", {
      text: "Select your model below and enable processing in the General tab."
    });
    const tip = infoBox.createEl("p");
    tip.style.cssText = "margin:8px 0 0;";
    tip.createEl("strong", { text: "Tip: " });
    tip.appendText(
      'Use the command palette \u2192 "Weaver: Stop Ollama" to free CPU when not needed, or "Weaver: Ensure Ollama is running" to start it only if offline.'
    );
    let urlTextInput;
    new import_obsidian.Setting(pane).setName("Provider").setDesc("Choose your local LLM server. Selecting Ollama fills the base URL automatically.").addDropdown((dd) => {
      PROVIDER_PRESETS.forEach((p) => dd.addOption(p.value, p.label));
      dd.setValue(detectProvider(this.plugin.settings.llmBaseUrl));
      dd.onChange(async (value) => {
        const preset = PROVIDER_PRESETS.find((p) => p.value === value);
        if (preset && preset.url) {
          this.plugin.settings.llmBaseUrl = preset.url;
          urlTextInput == null ? void 0 : urlTextInput.setValue(preset.url);
          await this.plugin.saveSettings();
        }
      });
    });
    new import_obsidian.Setting(pane).setName("Base URL").setDesc(
      "OpenAI-compatible API endpoint. Change only if using a non-standard port or a remote instance."
    ).addText((text) => {
      urlTextInput = text;
      text.setPlaceholder("http://localhost:11434/v1").setValue(this.plugin.settings.llmBaseUrl).onChange(async (value) => {
        this.plugin.settings.llmBaseUrl = value.trim().replace(/\/+$/, "");
        await this.plugin.saveSettings();
      });
    });
    let pullCmdCode;
    let modelTextInput;
    new import_obsidian.Setting(pane).setName("Model").setDesc(
      "Select a preset or type any model name Ollama has downloaded. Lighter models use less CPU; heavier models produce richer concepts."
    ).addDropdown((dd) => {
      MODEL_PRESETS.forEach((m) => dd.addOption(m.value, m.label));
      dd.setValue(detectModelPreset(this.plugin.settings.modelName));
      dd.onChange(async (value) => {
        if (value !== "custom") {
          this.plugin.settings.modelName = value;
          modelTextInput == null ? void 0 : modelTextInput.setValue(value);
          if (pullCmdCode) pullCmdCode.textContent = `ollama pull ${value}`;
          await this.plugin.saveSettings();
        }
      });
    }).addText((text) => {
      modelTextInput = text;
      text.setPlaceholder("llama3.2").setValue(this.plugin.settings.modelName).onChange(async (value) => {
        const trimmed = value.trim();
        this.plugin.settings.modelName = trimmed;
        if (pullCmdCode) pullCmdCode.textContent = `ollama pull ${trimmed || "llama3.2"}`;
        await this.plugin.saveSettings();
      });
      text.inputEl.style.width = "140px";
    });
    pane.createEl("h4", { text: "Pull Model Command", cls: "wv-subsection-heading" });
    const cmdSetting = new import_obsidian.Setting(pane).setDesc("Run this in a terminal to download the selected model. Only needed once per model.").addButton((btn) => {
      btn.setButtonText("Copy").onClick(() => {
        const cmd = `ollama pull ${this.plugin.settings.modelName}`;
        navigator.clipboard.writeText(cmd).then(() => {
          btn.setButtonText("Copied");
          setTimeout(() => btn.setButtonText("Copy"), 2e3);
        });
      });
    });
    pullCmdCode = cmdSetting.descEl.createEl("code");
    pullCmdCode.textContent = `ollama pull ${this.plugin.settings.modelName}`;
    pullCmdCode.style.cssText = "display:block;margin-top:6px;padding:4px 10px;background:var(--background-primary-alt);border-radius:4px;font-family:var(--font-monospace);font-size:0.9em;";
  }
  // ── Processing tab ───────────────────────────────────────────────────────────
  renderProcessingTab(pane) {
    new import_obsidian.Setting(pane).setName("Processing interval (seconds)").setDesc(
      "Seconds between each file tick. Higher = less CPU pressure. At 30 s, a 100-file vault takes ~50 min to fully index. Minimum: 10."
    ).addText(
      (text) => text.setPlaceholder("30").setValue(String(this.plugin.settings.processingIntervalSec)).onChange(async (value) => {
        const n = parseInt(value, 10);
        if (!isNaN(n) && n >= 10) {
          this.plugin.settings.processingIntervalSec = n;
          await this.plugin.saveSettings();
        }
      })
    );
    new import_obsidian.Setting(pane).setName("Max characters per chunk").setDesc(
      "Files are split into chunks of this size before being sent to the LLM. ~8,000 chars \u2248 2,000 tokens \u2014 safe for most local models."
    ).addText(
      (text) => text.setPlaceholder("8000").setValue(String(this.plugin.settings.maxCharsPerFile)).onChange(async (value) => {
        const n = parseInt(value, 10);
        if (!isNaN(n) && n >= 500) {
          this.plugin.settings.maxCharsPerFile = n;
          await this.plugin.saveSettings();
        }
      })
    );
    new import_obsidian.Setting(pane).setName("Chunk overlap (characters)").setDesc(
      "Characters repeated at the start of each new chunk to avoid missing concepts that straddle a boundary. Default: 200."
    ).addText(
      (text) => text.setPlaceholder("200").setValue(String(this.plugin.settings.chunkOverlapChars)).onChange(async (value) => {
        const n = parseInt(value, 10);
        if (!isNaN(n) && n >= 0 && n <= 1e3) {
          this.plugin.settings.chunkOverlapChars = n;
          await this.plugin.saveSettings();
        }
      })
    );
    new import_obsidian.Setting(pane).setName("Max concepts per file chunk").setDesc(
      "Maximum concepts the LLM may return per chunk. Total is capped at 2x this value for multi-chunk files."
    ).addText(
      (text) => text.setPlaceholder("5").setValue(String(this.plugin.settings.maxConceptsPerFile)).onChange(async (value) => {
        const n = parseInt(value, 10);
        if (!isNaN(n) && n >= 1 && n <= 20) {
          this.plugin.settings.maxConceptsPerFile = n;
          await this.plugin.saveSettings();
        }
      })
    );
    new import_obsidian.Setting(pane).setName("Minimum files per concept node").setDesc(
      "A concept node is only created once at least this many files share the concept. Prevents one-off mentions from generating nodes."
    ).addText(
      (text) => text.setPlaceholder("2").setValue(String(this.plugin.settings.minFilesForConcept)).onChange(async (value) => {
        const n = parseInt(value, 10);
        if (!isNaN(n) && n >= 2) {
          this.plugin.settings.minFilesForConcept = n;
          await this.plugin.saveSettings();
        }
      })
    );
    pane.createEl("h4", { text: "Folders", cls: "wv-subsection-heading" });
    new import_obsidian.Setting(pane).setName("Source folders").setDesc(
      "One vault-relative folder path per line. Only files inside these folders are processed. The concepts folder is always excluded."
    ).addTextArea((area) => {
      area.setPlaceholder("00 Inbox\n01 Daily\n02 Projects").setValue(this.plugin.settings.folders.join("\n")).onChange(async (value) => {
        this.plugin.settings.folders = value.split("\n").map((f) => f.trim()).filter(Boolean);
        await this.plugin.saveSettings();
      });
      area.inputEl.rows = 6;
      area.inputEl.style.width = "100%";
    });
    new import_obsidian.Setting(pane).setName("Concepts folder").setDesc(
      "Vault folder where concept node files are written. Excluded from source processing. Created automatically if absent."
    ).addText(
      (text) => text.setPlaceholder("_Concepts").setValue(this.plugin.settings.conceptsFolder).onChange(async (value) => {
        this.plugin.settings.conceptsFolder = value.trim();
        await this.plugin.saveSettings();
        this.display();
      })
    );
    this.renderConceptsFolderAdvisory(pane);
    this.renderPromptSetting(
      pane,
      "Concept Extraction Prompt",
      "Sent when extracting concepts from a file chunk. Must return a JSON array of strings. {MAX} is replaced at runtime with the max-concepts-per-chunk value.",
      () => this.plugin.settings.extractionSystemPrompt,
      (v) => {
        this.plugin.settings.extractionSystemPrompt = v;
      },
      DEFAULT_EXTRACTION_PROMPT
    );
  }
  // ── Concepts tab ─────────────────────────────────────────────────────────────
  renderConceptsTab(pane) {
    pane.createEl("h4", { text: "Inter-Concept Linking", cls: "wv-subsection-heading" });
    new import_obsidian.Setting(pane).setName("Enable inter-concept linking").setDesc(
      'Each concept node update includes an extra LLM call to find related concept nodes, then adds a "Related Concepts" wikilink section. Off by default \u2014 adds ~1 LLM call per concept node update.'
    ).addToggle(
      (toggle) => toggle.setValue(this.plugin.settings.enableInterConceptLinks).onChange(async (value) => {
        this.plugin.settings.enableInterConceptLinks = value;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(pane).setName("Max related concepts per node").setDesc(
      `Maximum number of related concept links to add to each concept node's "Related Concepts" section.`
    ).addText(
      (text) => text.setPlaceholder("5").setValue(String(this.plugin.settings.maxRelatedConcepts)).onChange(async (value) => {
        const n = parseInt(value, 10);
        if (!isNaN(n) && n >= 1 && n <= 20) {
          this.plugin.settings.maxRelatedConcepts = n;
          await this.plugin.saveSettings();
        }
      })
    );
    this.renderPromptSetting(
      pane,
      "Inter-Concept Linking Prompt",
      "Sent when finding related concept nodes. Use {CONCEPT} for the concept name, {LIST} for the list of all other concepts, {MAX} for the limit. Must return a JSON array of exact concept names.",
      () => this.plugin.settings.interConceptLinksPrompt,
      (v) => {
        this.plugin.settings.interConceptLinksPrompt = v;
      },
      DEFAULT_INTER_CONCEPT_PROMPT
    );
    pane.createEl("h4", { text: "Concept Node Properties", cls: "wv-subsection-heading" });
    pane.createEl("p", {
      cls: "wv-muted-desc",
      text: "These YAML properties are added to every concept node's frontmatter. Enable the ones you want and set their values."
    });
    const propList = pane.createEl("div", { cls: "wv-prop-list" });
    this.plugin.settings.conceptNodeProperties.forEach(
      (prop, idx) => this.renderPropertyRow(propList, prop, idx)
    );
    const addBtn = pane.createEl("button", { text: "+ Add property", cls: "wv-prop-add-btn" });
    addBtn.addEventListener("click", async () => {
      this.plugin.settings.conceptNodeProperties.push({ key: "", value: "", enabled: true });
      await this.plugin.saveSettings();
      this.display();
    });
    this.renderPropertiesExamples(pane);
    this.renderPromptSetting(
      pane,
      "Concept Summary Prompt",
      "Sent when generating the synthesis paragraph for a concept node. The user message includes the concept name and excerpts from all related files.",
      () => this.plugin.settings.summarySystemPrompt,
      (v) => {
        this.plugin.settings.summarySystemPrompt = v;
      },
      DEFAULT_SUMMARY_PROMPT
    );
  }
  // ── Concepts folder advisory ──────────────────────────────────────────────────
  renderConceptsFolderAdvisory(pane) {
    const folderPath = (0, import_obsidian.normalizePath)(this.plugin.app.vault.getRoot().path === "/" ? this.plugin.settings.conceptsFolder : this.plugin.settings.conceptsFolder);
    const normalized = (0, import_obsidian.normalizePath)(this.plugin.settings.conceptsFolder);
    const existingMd = this.plugin.app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(normalized + "/"));
    if (existingMd.length === 0) return;
    const box = pane.createEl("div", { cls: "wv-advisory-box" });
    box.createEl("strong", {
      text: `${existingMd.length} existing file(s) found in "${normalized}".`
    });
    box.createEl("p", {
      text: "Vault Weaver will overwrite any file whose slug matches a concept it generates. Files with non-matching names are left untouched."
    });
    const ul = box.createEl("ul");
    ul.createEl("li", {
      text: "Keep as-is \u2014 Weaver overwrites matching slugs on the next processing cycle. Non-Weaver files are safe."
    });
    ul.createEl("li", {
      text: "Clear manually \u2014 delete files you no longer want before enabling processing."
    });
    ul.createEl("li", {
      text: "Choose a different folder \u2014 enter a new path above to start fresh without touching existing files."
    });
    const clearBtn = pane.createEl("button", {
      text: `Clear all ${existingMd.length} file(s) in this folder`,
      cls: "wv-danger-btn"
    });
    clearBtn.addEventListener("click", async () => {
      const confirmed = confirm(
        `Move ${existingMd.length} file(s) from "${normalized}" to trash? This cannot be easily undone.`
      );
      if (!confirmed) return;
      for (const f of existingMd) await this.plugin.app.vault.trash(f, true);
      this.display();
    });
  }
  // ── Properties examples ───────────────────────────────────────────────────────
  renderPropertiesExamples(pane) {
    const details = pane.createEl("details", { cls: "wv-examples-details" });
    const summary = details.createEl("summary", { cls: "wv-examples-summary" });
    summary.setText("Property examples and Dataview ideas");
    const inner = details.createEl("div", { cls: "wv-examples-inner" });
    const rows = [
      ["tags", "concept-node", "Groups all concept nodes under a shared tag. Query: FROM #concept-node"],
      ["type", "concept", 'Used in Dataview: TABLE concept, file_count WHERE type = "concept"'],
      ["cssclass", "concept-node", "Applies a CSS snippet class to the note view (requires Obsidian snippets)."],
      ["status", "auto", 'Track review state. Query: WHERE status != "reviewed" SORT file_count DESC'],
      ["status", "reviewed", "Mark a concept node as manually reviewed after checking it."],
      ["aliases", "[]", "Add search aliases. Obsidian Quick Switcher will find the note by alias."],
      ["moc", "", "Empty value marks this as a Map of Content node \u2014 useful with Canvas."],
      ["source", "vault-weaver", 'Mark the generator for filtering: WHERE source = "vault-weaver"']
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
    tip.createEl("strong", { text: "Dataview query example \u2014 " });
    tip.appendText("paste into a note to list all concept nodes ordered by file count:");
    const dv = inner.createEl("pre", { cls: "wv-examples-code" });
    dv.createEl("code", {
      text: `\`\`\`dataview
TABLE concept, file_count, status
FROM "_Concepts"
WHERE type = "concept"
SORT file_count DESC
\`\`\``
    });
  }
  // ── Prompt setting helper ─────────────────────────────────────────────────────
  renderPromptSetting(pane, heading, desc, getValue, setValue, defaultValue) {
    pane.createEl("h4", { text: heading, cls: "wv-subsection-heading" });
    new import_obsidian.Setting(pane).setDesc(desc).addButton(
      (btn) => btn.setButtonText("Reset to default").setWarning().onClick(async () => {
        setValue(defaultValue);
        await this.plugin.saveSettings();
        this.display();
      })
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
  renderPropertyRow(container, prop, idx) {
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
  injectCss() {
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
};
function stylePromptArea(el) {
  el.rows = 8;
  el.style.cssText = "width:100%;font-family:var(--font-monospace);font-size:0.85em;margin-bottom:16px;resize:vertical;";
}
function serializeProperties(props) {
  return props.filter((p) => p.enabled && p.key.trim()).map((p) => `${p.key.trim()}: ${p.value}`);
}

// src/concept-index.ts
var ConceptIndex = class {
  constructor(plugin) {
    this.plugin = plugin;
    this.data = { version: 1, fileEntries: {}, conceptNodes: {} };
  }
  async load() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    try {
      const raw = await this.plugin.loadData();
      const stored = raw == null ? void 0 : raw.index;
      const rawNodes = (_a = stored == null ? void 0 : stored.conceptNodes) != null ? _a : {};
      const migratedNodes = {};
      for (const [slug, n] of Object.entries(rawNodes)) {
        migratedNodes[slug] = {
          slug: (_b = n.slug) != null ? _b : slug,
          displayName: (_c = n.displayName) != null ? _c : slug,
          filePaths: (_d = n.filePaths) != null ? _d : [],
          summaryUpdatedAt: (_e = n.summaryUpdatedAt) != null ? _e : 0,
          relatedConcepts: (_f = n.relatedConcepts) != null ? _f : [],
          relatedConceptsUpdatedAt: (_g = n.relatedConceptsUpdatedAt) != null ? _g : 0,
          conceptCountAtLastLinkUpdate: (_h = n.conceptCountAtLastLinkUpdate) != null ? _h : 0
        };
      }
      this.data = {
        version: 1,
        fileEntries: (_i = stored == null ? void 0 : stored.fileEntries) != null ? _i : {},
        conceptNodes: migratedNodes
      };
    } catch (e) {
      this.data = { version: 1, fileEntries: {}, conceptNodes: {} };
    }
  }
  async save(settings) {
    var _a;
    const existing = (_a = await this.plugin.loadData()) != null ? _a : {};
    await this.plugin.saveData({ ...existing, settings, index: this.data });
  }
  // ── Dirty detection ───────────────────────────────────────────────────────
  isFileDirty(path, currentMtime) {
    const entry = this.data.fileEntries[path];
    return !entry || entry.mtime < currentMtime;
  }
  // ── File entries ──────────────────────────────────────────────────────────
  getFileEntry(path) {
    return this.data.fileEntries[path];
  }
  updateFileEntry(path, mtime, concepts) {
    this.data.fileEntries[path] = { path, mtime, processedAt: Date.now(), concepts };
  }
  getAllFilePaths() {
    return Object.keys(this.data.fileEntries);
  }
  getStalestFilePath(paths) {
    var _a;
    let stalest = null;
    for (const p of paths) {
      const entry = this.data.fileEntries[p];
      if (!entry) return p;
      if (!stalest || entry.processedAt < stalest.processedAt) {
        stalest = entry;
      }
    }
    return (_a = stalest == null ? void 0 : stalest.path) != null ? _a : null;
  }
  getLatestProcessedAtForFiles(filePaths) {
    let latest = 0;
    for (const p of filePaths) {
      const entry = this.data.fileEntries[p];
      if (entry && entry.processedAt > latest) {
        latest = entry.processedAt;
      }
    }
    return latest;
  }
  resetAllProcessedTimestamps() {
    for (const entry of Object.values(this.data.fileEntries)) {
      entry.processedAt = 0;
    }
  }
  // ── Concept nodes ─────────────────────────────────────────────────────────
  getConceptNode(slug) {
    return this.data.conceptNodes[slug];
  }
  getAllConceptNodes() {
    return Object.values(this.data.conceptNodes);
  }
  getAllConceptSlugs() {
    return Object.keys(this.data.conceptNodes);
  }
  getConceptCount() {
    return Object.keys(this.data.conceptNodes).length;
  }
  addFileToConcept(slug, displayName, filePath) {
    if (!this.data.conceptNodes[slug]) {
      this.data.conceptNodes[slug] = {
        slug,
        displayName,
        filePaths: [],
        summaryUpdatedAt: 0,
        relatedConcepts: [],
        relatedConceptsUpdatedAt: 0,
        conceptCountAtLastLinkUpdate: 0
      };
    }
    const node = this.data.conceptNodes[slug];
    if (!node.filePaths.includes(filePath)) {
      node.filePaths.push(filePath);
    }
  }
  removeFileFromConcept(slug, filePath) {
    const node = this.data.conceptNodes[slug];
    if (!node) return;
    node.filePaths = node.filePaths.filter((p) => p !== filePath);
    if (node.filePaths.length === 0) {
      delete this.data.conceptNodes[slug];
    }
  }
  markNodeUpdated(slug) {
    const node = this.data.conceptNodes[slug];
    if (node) node.summaryUpdatedAt = Date.now();
  }
  setRelatedConcepts(slug, related) {
    const node = this.data.conceptNodes[slug];
    if (node) node.relatedConcepts = related;
  }
  markInterConceptLinksUpdated(slug, totalConceptCount) {
    const node = this.data.conceptNodes[slug];
    if (node) {
      node.relatedConceptsUpdatedAt = Date.now();
      node.conceptCountAtLastLinkUpdate = totalConceptCount;
    }
  }
  clearIndex() {
    this.data = { version: 1, fileEntries: {}, conceptNodes: {} };
  }
  getStats() {
    return {
      fileCount: Object.keys(this.data.fileEntries).length,
      conceptCount: Object.keys(this.data.conceptNodes).length
    };
  }
};
function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-").replace(/-+/g, "-");
}

// src/llm-client.ts
var import_obsidian2 = require("obsidian");
var LlmClient = class {
  constructor(baseUrl, modelName, extractionSystemPrompt, summarySystemPrompt, interConceptLinksPrompt) {
    this.baseUrl = baseUrl;
    this.modelName = modelName;
    this.extractionSystemPrompt = extractionSystemPrompt;
    this.summarySystemPrompt = summarySystemPrompt;
    this.interConceptLinksPrompt = interConceptLinksPrompt;
  }
  // ── Concept extraction ────────────────────────────────────────────────────
  async extractConcepts(content, filePath, maxConcepts) {
    const system = this.extractionSystemPrompt.replace("{MAX}", String(maxConcepts));
    const user = `Extract the key concepts from this note.

File: ${filePath}

Content:
${content}`;
    const text = await this.complete(system, user);
    return parseConcepts(text, maxConcepts);
  }
  // ── Concept summarization ─────────────────────────────────────────────────
  async summarizeConcept(conceptName, snippets) {
    const excerpts = snippets.map((s) => `--- [[${s.filePath}]] ---
${s.excerpt}`).join("\n\n");
    const user = `Concept: ${conceptName}

The following excerpts are from notes in this vault that discuss this concept:

${excerpts}

Write a summary paragraph for the concept node file.`;
    return await this.complete(this.summarySystemPrompt, user);
  }
  // ── Inter-concept linking ─────────────────────────────────────────────────
  /**
   * Given a concept and the full list of other concept display names in the vault,
   * returns slugs of concepts the LLM judges to be semantically related.
   * Cross-references returned names against knownSlugs to avoid hallucination.
   */
  async findRelatedConcepts(conceptName, allConceptNames, knownSlugByName, maxRelated) {
    var _a;
    if (allConceptNames.length === 0) return [];
    const list = allConceptNames.map((n) => `- ${n}`).join("\n");
    const system = this.interConceptLinksPrompt.replace(/\{CONCEPT\}/g, conceptName).replace(/\{MAX\}/g, String(maxRelated)).replace(/\{LIST\}/g, list);
    const user = `Find concepts related to "${conceptName}" from the list above.`;
    const text = await this.complete(system, user);
    const names = parseStringArray(text, maxRelated);
    const result = [];
    for (const name of names) {
      const slug = (_a = knownSlugByName.get(name.toLowerCase())) != null ? _a : knownSlugByName.get(slugify(name));
      if (slug) result.push(slug);
    }
    return result;
  }
  // ── Core completion ───────────────────────────────────────────────────────
  async complete(system, user) {
    var _a, _b, _c, _d, _e, _f, _g;
    const response = await (0, import_obsidian2.requestUrl)({
      url: `${this.baseUrl}/chat/completions`,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.modelName,
        temperature: 0.1,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user }
        ]
      })
    });
    if (response.status < 200 || response.status >= 300) {
      throw new Error(
        `LLM request failed (${response.status}): ${(_b = (_a = response.text) == null ? void 0 : _a.slice(0, 200)) != null ? _b : ""}`
      );
    }
    const payload = response.json;
    return (_g = (_f = (_e = (_d = (_c = payload.choices) == null ? void 0 : _c[0]) == null ? void 0 : _d.message) == null ? void 0 : _e.content) == null ? void 0 : _f.trim()) != null ? _g : "";
  }
};
function parseConcepts(raw, maxConcepts) {
  return parseStringArray(raw, maxConcepts).map((s) => slugify(s)).filter(Boolean);
}
function parseStringArray(raw, limit) {
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      return arr.filter((item) => typeof item === "string").map((s) => s.trim()).filter(Boolean).slice(0, limit);
    }
  } catch (e) {
  }
  const matches = Array.from(raw.matchAll(/"([^"]+)"/g), (m) => m[1]);
  return matches.map((s) => s.trim()).filter(Boolean).slice(0, limit);
}

// src/node-writer.ts
var import_obsidian3 = require("obsidian");
var NodeWriter = class {
  constructor(app, conceptsFolder) {
    this.app = app;
    this.conceptsFolder = conceptsFolder;
  }
  async updateConceptNode(node, summary, properties) {
    const filePath = (0, import_obsidian3.normalizePath)(`${this.conceptsFolder}/${node.slug}.md`);
    const today = isoDate();
    const existing = this.app.vault.getAbstractFileByPath(filePath);
    const createdDate = existing instanceof import_obsidian3.TFile ? await this.extractCreatedDate(existing) : today;
    const content = renderConceptNode(
      node,
      summary,
      createdDate,
      today,
      properties,
      this.conceptsFolder
    );
    if (existing instanceof import_obsidian3.TFile) {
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
  async readExistingSummary(slug) {
    var _a, _b;
    const filePath = (0, import_obsidian3.normalizePath)(`${this.conceptsFolder}/${slug}.md`);
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof import_obsidian3.TFile)) return null;
    try {
      const content = await this.app.vault.cachedRead(file);
      const match = content.match(/^> (.+)$/m);
      return (_b = (_a = match == null ? void 0 : match[1]) == null ? void 0 : _a.trim()) != null ? _b : null;
    } catch (e) {
      return null;
    }
  }
  async extractCreatedDate(file) {
    var _a;
    try {
      const content = await this.app.vault.cachedRead(file);
      const match = content.match(/^---[\s\S]*?^created:\s*(\S+)/m);
      return (_a = match == null ? void 0 : match[1]) != null ? _a : isoDate();
    } catch (e) {
      return isoDate();
    }
  }
  async deleteConceptNode(slug) {
    const filePath = (0, import_obsidian3.normalizePath)(`${this.conceptsFolder}/${slug}.md`);
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (file instanceof import_obsidian3.TFile) {
      await this.app.vault.trash(file, true);
    }
  }
  async ensureFolder(folderPath) {
    const normalized = (0, import_obsidian3.normalizePath)(folderPath.trim());
    const parts = normalized.split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      const existing = this.app.vault.getAbstractFileByPath(current);
      if (!existing) {
        await this.app.vault.createFolder(current);
      } else if (!(existing instanceof import_obsidian3.TFolder)) {
        throw new Error(
          `Cannot create folder "${normalized}" \u2014 "${current}" already exists as a file.`
        );
      }
    }
  }
};
function renderConceptNode(node, summary, createdDate, updatedDate, properties, conceptsFolder) {
  const title = toTitleCase(node.displayName.replace(/-/g, " "));
  const links = node.filePaths.map((p) => `- [[${p}]]`).join("\n");
  const extraLines = serializeProperties(properties);
  const parts = [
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
    ""
  ];
  if (node.relatedConcepts.length > 0) {
    const conceptLinks = node.relatedConcepts.map((slug) => `- [[${(0, import_obsidian3.normalizePath)(`${conceptsFolder}/${slug}`)}]]`).join("\n");
    parts.push("## Related Concepts", "", conceptLinks, "");
  }
  return parts.join("\n");
}
function isoDate() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
function toTitleCase(str) {
  return str.split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

// src/processor.ts
var import_obsidian4 = require("obsidian");
var Processor = class {
  constructor(app, settings, index, client, writer, onLlmStatusChange, onActivity) {
    this.app = app;
    this.settings = settings;
    this.index = index;
    this.client = client;
    this.writer = writer;
    this.onLlmStatusChange = onLlmStatusChange;
    this.onActivity = onActivity;
    this.isProcessing = false;
  }
  async tick() {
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
  pickNextFile() {
    var _a;
    const conceptsFolderNorm = (0, import_obsidian4.normalizePath)(this.settings.conceptsFolder);
    const allFiles = this.app.vault.getMarkdownFiles();
    const candidates = allFiles.filter((f) => {
      if (f.path === conceptsFolderNorm || f.path.startsWith(conceptsFolderNorm + "/")) {
        return false;
      }
      return this.settings.folders.some(
        (folder) => f.path.startsWith(folder + "/") || f.path.startsWith((0, import_obsidian4.normalizePath)(folder) + "/")
      );
    });
    const dirty = candidates.filter((f) => this.index.isFileDirty(f.path, f.stat.mtime)).sort((a, b) => b.stat.mtime - a.stat.mtime);
    if (dirty.length > 0) return dirty[0];
    const stalestPath = this.index.getStalestFilePath(candidates.map((f) => f.path));
    if (!stalestPath) return null;
    return (_a = this.app.vault.getFileByPath(stalestPath)) != null ? _a : null;
  }
  // ── Core processing ────────────────────────────────────────────────────────
  async processOneFile() {
    var _a, _b;
    const file = this.pickNextFile();
    if (!file) return;
    const raw = await this.app.vault.cachedRead(file);
    const fullContent = stripFrontmatter(raw);
    if (!fullContent.trim()) return;
    const chunks = splitIntoChunks(
      fullContent,
      this.settings.maxCharsPerFile,
      this.settings.chunkOverlapChars
    );
    const allConcepts = /* @__PURE__ */ new Set();
    try {
      for (const chunk of chunks) {
        const concepts = await this.client.extractConcepts(
          chunk,
          file.path,
          this.settings.maxConceptsPerFile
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
    const oldConcepts = (_a = oldEntry == null ? void 0 : oldEntry.concepts) != null ? _a : [];
    const added = newConcepts.filter((c) => !oldConcepts.includes(c));
    const removed = oldConcepts.filter((c) => !newConcepts.includes(c));
    for (const slug of removed) this.index.removeFileFromConcept(slug, file.path);
    for (const slug of added) {
      this.index.addFileToConcept(slug, slug.replace(/-/g, " "), file.path);
    }
    this.index.updateFileEntry(file.path, file.stat.mtime, newConcepts);
    const label = (_b = file.path.split("/").pop()) != null ? _b : file.path;
    this.onActivity(
      `Processed "${label}" \u2192 ${newConcepts.length} concept${newConcepts.length !== 1 ? "s" : ""}${chunks.length > 1 ? ` (${chunks.length} chunks)` : ""}`
    );
    const affected = /* @__PURE__ */ new Set([...added, ...removed, ...newConcepts]);
    for (const slug of affected) {
      await this.maybeUpdateConceptNode(slug);
    }
  }
  // ── Concept node update ────────────────────────────────────────────────────
  async maybeUpdateConceptNode(slug) {
    var _a;
    const node = this.index.getConceptNode(slug);
    if (!node) return;
    if (node.filePaths.length < this.settings.minFilesForConcept) return;
    const nodePath = (0, import_obsidian4.normalizePath)(`${this.settings.conceptsFolder}/${slug}.md`);
    const nodeExists = this.app.vault.getAbstractFileByPath(nodePath) instanceof import_obsidian4.TFile;
    const latestProcessedAt = this.index.getLatestProcessedAtForFiles(node.filePaths);
    const needsSummaryUpdate = !nodeExists || node.summaryUpdatedAt < latestProcessedAt;
    let summary;
    if (needsSummaryUpdate) {
      const snippets = await this.buildSnippets(node.filePaths);
      try {
        summary = await this.client.summarizeConcept(node.displayName, snippets);
      } catch (err) {
        console.warn(`[vault-weaver] summarization failed for concept "${slug}":`, err);
        return;
      }
    } else {
      summary = (_a = await this.writer.readExistingSummary(slug)) != null ? _a : "";
      if (!summary) return;
    }
    await this.writer.updateConceptNode(node, summary, this.settings.conceptNodeProperties);
    if (needsSummaryUpdate) {
      this.index.markNodeUpdated(slug);
      this.onActivity(
        nodeExists ? `Updated concept node: ${slug}` : `Created concept node: ${slug}`
      );
    }
    await this.maybeUpdateInterConceptLinks(slug, summary);
  }
  // ── Inter-concept linking ──────────────────────────────────────────────────
  async maybeUpdateInterConceptLinks(slug, summary) {
    if (!this.settings.enableInterConceptLinks) return;
    const node = this.index.getConceptNode(slug);
    if (!node) return;
    const totalConcepts = this.index.getConceptCount();
    if (node.relatedConceptsUpdatedAt > 0 && node.conceptCountAtLastLinkUpdate === totalConcepts) {
      return;
    }
    const allSlugs = this.index.getAllConceptSlugs().filter((s) => s !== slug);
    if (allSlugs.length === 0) return;
    const knownSlugByName = /* @__PURE__ */ new Map();
    for (const s of allSlugs) {
      const n = this.index.getConceptNode(s);
      if (n) {
        knownSlugByName.set(n.displayName.toLowerCase(), s);
        knownSlugByName.set(s, s);
      }
    }
    const allDisplayNames = allSlugs.map((s) => {
      var _a;
      return (_a = this.index.getConceptNode(s)) == null ? void 0 : _a.displayName;
    }).filter((d) => Boolean(d));
    let related;
    try {
      related = await this.client.findRelatedConcepts(
        node.displayName,
        allDisplayNames,
        knownSlugByName,
        this.settings.maxRelatedConcepts
      );
    } catch (err) {
      console.warn(`[vault-weaver] inter-concept linking failed for "${slug}":`, err);
      return;
    }
    this.index.setRelatedConcepts(slug, related);
    this.index.markInterConceptLinksUpdated(slug, totalConcepts);
    await this.writer.updateConceptNode(node, summary, this.settings.conceptNodeProperties);
    if (related.length > 0) {
      this.onActivity(`Linked "${slug}" \u2192 [${related.slice(0, 3).join(", ")}${related.length > 3 ? "\u2026" : ""}]`);
    }
  }
  async buildSnippets(filePaths) {
    const snippets = [];
    for (const path of filePaths) {
      const file = this.app.vault.getFileByPath(path);
      if (!(file instanceof import_obsidian4.TFile)) continue;
      try {
        const raw = await this.app.vault.cachedRead(file);
        const excerpt = stripFrontmatter(raw).slice(0, 400).trim();
        if (excerpt) snippets.push({ filePath: path, excerpt });
      } catch (e) {
      }
    }
    return snippets;
  }
  // ── Bulk operations ────────────────────────────────────────────────────────
  async rebuildAll() {
    new import_obsidian4.Notice("[Vault Weaver] Full rebuild started \u2014 all files will be reprocessed.");
    this.index.resetAllProcessedTimestamps();
    this.onActivity("Full rebuild triggered \u2014 all files queued for reprocessing");
    new import_obsidian4.Notice("[Vault Weaver] Index reset. Files will reprocess on the next ticks.");
  }
};
function stripFrontmatter(content) {
  return content.replace(/^---[\s\S]*?---\n?/, "").trim();
}
function splitIntoChunks(content, chunkSize, overlap) {
  if (content.length <= chunkSize) return [content];
  const safeOverlap = Math.min(overlap, Math.floor(chunkSize / 2));
  const step = chunkSize - safeOverlap;
  const chunks = [];
  for (let offset = 0; offset < content.length; offset += step) {
    chunks.push(content.slice(offset, offset + chunkSize));
    if (offset + chunkSize >= content.length) break;
  }
  return chunks;
}

// src/popover.ts
var import_obsidian5 = require("obsidian");
var WeaverPopover = class {
  constructor(anchorRect, plugin) {
    this.anchorRect = anchorRect;
    this.plugin = plugin;
    this.el = document.body.createEl("div");
    this.el.addClass("vault-weaver-popover");
    this.applyStyles();
  }
  open() {
    this.render();
    setTimeout(() => {
      const handler = (e) => {
        if (!this.el.contains(e.target)) {
          this.plugin.onPopoverClosed();
        }
      };
      document.addEventListener("click", handler, { once: true });
    }, 0);
  }
  close() {
    this.el.remove();
  }
  // ── Live update API ────────────────────────────────────────────────────────
  refreshStatus() {
    if (!this.statusLineEl) return;
    this.statusLineEl.empty();
    this.buildStatusContent(this.statusLineEl);
  }
  pushLogEntry(entry) {
    var _a;
    if (!this.logContainerEl) return;
    const empty = this.logContainerEl.querySelector(".wv-log-empty");
    empty == null ? void 0 : empty.remove();
    const row = this.buildLogRow(entry);
    this.logContainerEl.insertBefore(row, this.logContainerEl.firstChild);
    while (this.logContainerEl.children.length > 200) {
      (_a = this.logContainerEl.lastChild) == null ? void 0 : _a.remove();
    }
  }
  // ── Rendering ──────────────────────────────────────────────────────────────
  render() {
    this.el.empty();
    const header = this.el.createEl("div", { cls: "wv-header" });
    const titleEl = header.createEl("span", { cls: "wv-title" });
    const titleIcon = titleEl.createEl("span", { cls: "wv-title-icon" });
    (0, import_obsidian5.setIcon)(titleIcon, "cog");
    titleEl.appendText(" Vault Weaver");
    this.statusLineEl = this.el.createEl("div", { cls: "wv-status" });
    this.buildStatusContent(this.statusLineEl);
    this.el.createEl("hr", { cls: "wv-divider" });
    const controls = this.el.createEl("div", { cls: "wv-controls" });
    const pauseBtn = makeIconBtn(
      controls,
      this.plugin.manuallyPaused ? "play" : "pause",
      this.plugin.manuallyPaused ? "Resume" : "Pause",
      "wv-btn"
    );
    pauseBtn.addEventListener("click", () => {
      this.plugin.manuallyPaused = !this.plugin.manuallyPaused;
      this.plugin.updateStatusBar();
      pauseBtn.empty();
      iconBtnContent(
        pauseBtn,
        this.plugin.manuallyPaused ? "play" : "pause",
        this.plugin.manuallyPaused ? "Resume" : "Pause"
      );
    });
    const enableBtn = makeIconBtn(
      controls,
      this.plugin.settings.enabled ? "power-off" : "power",
      this.plugin.settings.enabled ? "Disable" : "Enable",
      "wv-btn"
    );
    enableBtn.addEventListener("click", () => {
      this.plugin.settings.enabled = !this.plugin.settings.enabled;
      void this.plugin.saveSettings();
      enableBtn.empty();
      iconBtnContent(
        enableBtn,
        this.plugin.settings.enabled ? "power-off" : "power",
        this.plugin.settings.enabled ? "Disable" : "Enable"
      );
    });
    this.el.createEl("hr", { cls: "wv-divider" });
    this.el.createEl("div", { text: "Activity Log", cls: "wv-log-label" });
    this.logContainerEl = this.el.createEl("div", { cls: "wv-log" });
    const entries = this.plugin.activityLog;
    if (entries.length === 0) {
      this.logContainerEl.createEl("div", { text: "No activity yet.", cls: "wv-log-empty" });
    } else {
      for (let i = entries.length - 1; i >= 0; i--) {
        this.logContainerEl.appendChild(this.buildLogRow(entries[i]));
      }
    }
  }
  buildStatusContent(el) {
    const stats = this.plugin.index.getStats();
    el.appendText(`${this.getStateLabel()} \xB7 ${stats.fileCount} files \xB7 ${stats.conceptCount} nodes \xB7 `);
    this.ollamaStatusEl = el.createEl("span", { cls: "wv-ollama-status" });
    this.updateOllamaStatus();
  }
  updateOllamaStatus() {
    if (!this.ollamaStatusEl) return;
    this.ollamaStatusEl.empty();
    if (this.plugin.llmOffline) {
      const iconEl = this.ollamaStatusEl.createEl("span", { cls: "wv-ollama-icon wv-ollama-offline" });
      (0, import_obsidian5.setIcon)(iconEl, "wifi-off");
      this.ollamaStatusEl.appendText(" offline");
      const startBtn = this.ollamaStatusEl.createEl("button", { cls: "wv-ollama-start-btn" });
      const startIcon = startBtn.createEl("span");
      (0, import_obsidian5.setIcon)(startIcon, "play-circle");
      startBtn.appendText(" Start");
      startBtn.addEventListener("click", () => void this.plugin.ensureOllama());
    } else {
      const iconEl = this.ollamaStatusEl.createEl("span", { cls: "wv-ollama-icon wv-ollama-running" });
      (0, import_obsidian5.setIcon)(iconEl, "wifi");
      this.ollamaStatusEl.appendText(" running");
    }
  }
  buildLogRow(entry) {
    const row = document.createElement("div");
    row.className = `wv-log-row wv-log-${entry.level}`;
    const time = new Date(entry.ts);
    const hh = String(time.getHours()).padStart(2, "0");
    const mm = String(time.getMinutes()).padStart(2, "0");
    const ss = String(time.getSeconds()).padStart(2, "0");
    const tsSpan = document.createElement("span");
    tsSpan.className = "wv-log-ts";
    tsSpan.textContent = `${hh}:${mm}:${ss}`;
    const msgSpan = document.createElement("span");
    msgSpan.className = "wv-log-msg";
    msgSpan.textContent = "  " + entry.msg;
    row.appendChild(tsSpan);
    row.appendChild(msgSpan);
    return row;
  }
  getStateLabel() {
    if (!this.plugin.settings.enabled) return "Disabled";
    if (this.plugin.llmOffline) return "LLM offline";
    if (this.plugin.manuallyPaused) return "Paused";
    if (this.plugin.isOnBattery && this.plugin.settings.pauseOnBattery) return "Paused (battery)";
    return "Active";
  }
  // ── Styles ─────────────────────────────────────────────────────────────────
  applyStyles() {
    const r = this.anchorRect;
    const el = this.el;
    el.style.position = "fixed";
    el.style.bottom = `${window.innerHeight - r.top + 6}px`;
    el.style.right = `${window.innerWidth - r.right}px`;
    el.style.width = "340px";
    el.style.maxHeight = "400px";
    el.style.display = "flex";
    el.style.flexDirection = "column";
    el.style.zIndex = "9999";
    el.style.borderRadius = "6px";
    el.style.overflow = "hidden";
    el.style.background = "var(--background-primary)";
    el.style.border = "1px solid var(--background-modifier-border)";
    el.style.boxShadow = "0 4px 16px rgba(0,0,0,0.25)";
    el.style.color = "var(--text-normal)";
    el.style.fontSize = "var(--font-ui-small)";
    if (!document.getElementById("vault-weaver-popover-css")) {
      const style = document.head.createEl("style");
      style.id = "vault-weaver-popover-css";
      style.textContent = `
        .vault-weaver-popover { font-family: var(--font-interface); }
        .wv-header {
          display: flex; align-items: center;
          padding: 8px 10px 6px;
          background: var(--background-secondary);
          border-bottom: 1px solid var(--background-modifier-border);
          flex-shrink: 0;
        }
        .wv-title { font-weight: 600; display: inline-flex; align-items: center; gap: 5px; }
        .wv-title-icon svg { width: 14px; height: 14px; vertical-align: middle; }
        .wv-status {
          display: flex; align-items: center; flex-wrap: wrap;
          padding: 6px 10px;
          color: var(--text-muted);
          font-size: var(--font-ui-smaller);
          flex-shrink: 0;
        }
        .wv-ollama-status { display: inline-flex; align-items: center; gap: 3px; }
        .wv-ollama-icon svg { width: 12px; height: 12px; }
        .wv-ollama-running { color: var(--color-green, #4caf50); }
        .wv-ollama-offline { color: var(--text-warning, #e0a84b); }
        .wv-ollama-start-btn {
          display: inline-flex; align-items: center; gap: 3px;
          background: var(--interactive-normal);
          border: 1px solid var(--background-modifier-border);
          border-radius: 3px; padding: 1px 6px; cursor: pointer;
          color: var(--text-normal); font-size: var(--font-ui-smaller);
          margin-left: 5px;
        }
        .wv-ollama-start-btn svg { width: 11px; height: 11px; }
        .wv-ollama-start-btn:hover { background: var(--interactive-hover); }
        .wv-divider {
          margin: 0; border: none;
          border-top: 1px solid var(--background-modifier-border);
          flex-shrink: 0;
        }
        .wv-controls {
          display: flex; gap: 8px; padding: 8px 10px;
          flex-shrink: 0;
        }
        .wv-btn {
          flex: 1; display: inline-flex; align-items: center; justify-content: center;
          gap: 5px; padding: 4px 8px; border-radius: 4px; cursor: pointer;
          background: var(--interactive-normal);
          border: 1px solid var(--background-modifier-border);
          color: var(--text-normal);
          font-size: var(--font-ui-small);
        }
        .wv-btn svg { width: 13px; height: 13px; }
        .wv-btn:hover { background: var(--interactive-hover); }
        .wv-log-label {
          padding: 4px 10px 2px;
          font-size: var(--font-ui-smaller);
          font-weight: 600;
          color: var(--text-muted);
          text-transform: uppercase;
          letter-spacing: 0.05em;
          flex-shrink: 0;
        }
        .wv-log {
          overflow-y: auto; flex: 1; padding: 4px 6px 6px;
          min-height: 60px;
        }
        .wv-log-empty { color: var(--text-faint); padding: 4px; font-style: italic; }
        .wv-log-row {
          display: flex; gap: 6px; padding: 2px 4px;
          border-radius: 3px; line-height: 1.4;
        }
        .wv-log-row:hover { background: var(--background-secondary); }
        .wv-log-ts { color: var(--text-faint); flex-shrink: 0; font-variant-numeric: tabular-nums; }
        .wv-log-msg { color: var(--text-normal); word-break: break-word; }
        .wv-log-warn .wv-log-msg { color: var(--text-warning, #e0a84b); }
        .wv-log-error .wv-log-msg { color: var(--text-error); }
        .wv-statusbar-icon svg { width: 12px; height: 12px; vertical-align: middle; }
      `;
    }
  }
};
function iconBtnContent(btn, iconName, label) {
  const iconSpan = btn.createEl("span");
  (0, import_obsidian5.setIcon)(iconSpan, iconName);
  btn.appendText(" " + label);
}
function makeIconBtn(parent, iconName, label, cls) {
  const btn = parent.createEl("button", { cls });
  iconBtnContent(btn, iconName, label);
  return btn;
}

// src/main.ts
var import_child_process = require("child_process");
var VaultWeaverPlugin = class extends import_obsidian6.Plugin {
  constructor() {
    super(...arguments);
    this.settings = { ...DEFAULT_SETTINGS };
    this.openPopover = null;
    this.isOnBattery = false;
    this.manuallyPaused = false;
    this.llmOffline = false;
    this.activityLog = [];
  }
  async onload() {
    await this.loadSettings();
    this.index = new ConceptIndex(this);
    await this.index.load();
    this.buildProcessor();
    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.style.cursor = "pointer";
    this.statusBarEl.addEventListener("click", (evt) => {
      evt.stopPropagation();
      if (this.openPopover) {
        this.openPopover.close();
        this.openPopover = null;
        return;
      }
      const popover = new WeaverPopover(
        evt.currentTarget.getBoundingClientRect(),
        this
      );
      this.openPopover = popover;
      popover.open();
    });
    this.updateStatusBar();
    await this.initBatteryMonitor();
    if (this.isOnBattery && this.settings.pauseOnBattery) {
      this.manuallyPaused = true;
      this.updateStatusBar();
    }
    this.registerInterval(
      window.setInterval(() => {
        if (this.shouldProcess()) {
          void this.processor.tick().then(() => this.updateStatusBar());
        }
      }, this.settings.processingIntervalSec * 1e3)
    );
    this.addCommand({
      id: "vault-weaver-process-now",
      name: "Process one file now",
      callback: () => {
        void this.processor.tick().then(() => this.updateStatusBar());
      }
    });
    this.addCommand({
      id: "vault-weaver-rebuild-all",
      name: "Rebuild all concept nodes",
      callback: () => {
        void this.processor.rebuildAll();
      }
    });
    this.addCommand({
      id: "vault-weaver-clear-index",
      name: "Clear index",
      callback: async () => {
        this.index.clearIndex();
        await this.saveSettingsAndIndex();
        new import_obsidian6.Notice("[Vault Weaver] Index cleared.");
        this.updateStatusBar();
      }
    });
    this.addCommand({
      id: "vault-weaver-pause-resume",
      name: "Pause / Resume processing",
      callback: () => {
        this.manuallyPaused = !this.manuallyPaused;
        this.updateStatusBar();
        new import_obsidian6.Notice(
          this.manuallyPaused ? "[Vault Weaver] Processing paused." : "[Vault Weaver] Processing resumed."
        );
      }
    });
    this.addCommand({
      id: "vault-weaver-ensure-ollama",
      name: "Ensure Ollama is running (start if offline)",
      callback: () => void this.ensureOllama()
    });
    this.addCommand({
      id: "vault-weaver-start-ollama",
      name: "Start Ollama",
      callback: () => this.startOllama()
    });
    this.addCommand({
      id: "vault-weaver-stop-ollama",
      name: "Stop Ollama",
      callback: () => this.stopOllama()
    });
    this.addSettingTab(new VaultWeaverSettingTab(this.app, this));
  }
  async onunload() {
    await this.saveSettingsAndIndex();
  }
  // ── Processor factory ──────────────────────────────────────────────────────
  buildProcessor() {
    const client = new LlmClient(
      this.settings.llmBaseUrl.replace(/\/+$/, ""),
      this.settings.modelName,
      this.settings.extractionSystemPrompt,
      this.settings.summarySystemPrompt,
      this.settings.interConceptLinksPrompt
    );
    const writer = new NodeWriter(this.app, this.settings.conceptsFolder);
    this.processor = new Processor(
      this.app,
      this.settings,
      this.index,
      client,
      writer,
      (offline) => {
        this.llmOffline = offline;
        this.updateStatusBar();
      },
      (msg, level = "info") => {
        var _a;
        const entry = { ts: Date.now(), msg, level };
        this.activityLog.push(entry);
        if (this.activityLog.length > 200) this.activityLog.shift();
        (_a = this.openPopover) == null ? void 0 : _a.pushLogEntry(entry);
      }
    );
  }
  // ── Processing gate ────────────────────────────────────────────────────────
  shouldProcess() {
    return this.settings.enabled && !this.manuallyPaused && !(this.isOnBattery && this.settings.pauseOnBattery);
  }
  // ── Status bar ─────────────────────────────────────────────────────────────
  updateStatusBar() {
    var _a;
    const stats = this.index.getStats();
    const tooltip = `${stats.fileCount} files indexed \xB7 ${stats.conceptCount} concepts`;
    let iconName;
    if (!this.settings.enabled) {
      iconName = "square";
    } else if (this.llmOffline) {
      iconName = "x-circle";
    } else if (this.manuallyPaused || this.isOnBattery && this.settings.pauseOnBattery) {
      iconName = "pause";
    } else {
      iconName = "cog";
    }
    this.statusBarEl.empty();
    const iconEl = this.statusBarEl.createEl("span", { cls: "wv-statusbar-icon" });
    (0, import_obsidian6.setIcon)(iconEl, iconName);
    this.statusBarEl.appendText(" Weaver");
    this.statusBarEl.setAttribute("aria-label", tooltip);
    this.statusBarEl.title = tooltip;
    (_a = this.openPopover) == null ? void 0 : _a.refreshStatus();
  }
  // ── Battery monitor ────────────────────────────────────────────────────────
  async initBatteryMonitor() {
    try {
      const nav = navigator;
      if (typeof nav.getBattery !== "function") return;
      const battery = await nav.getBattery();
      this.isOnBattery = !battery.charging;
      this.updateStatusBar();
      battery.addEventListener("chargingchange", () => {
        this.isOnBattery = !battery.charging;
        this.updateStatusBar();
        if (this.isOnBattery && this.settings.pauseOnBattery) {
          new import_obsidian6.Notice("[Vault Weaver] Paused \u2014 on battery power.");
        } else if (!this.isOnBattery && this.settings.enabled && !this.manuallyPaused) {
          new import_obsidian6.Notice("[Vault Weaver] Resumed \u2014 plugged in.");
        }
      });
    } catch (e) {
    }
  }
  // ── Ollama lifecycle ───────────────────────────────────────────────────────
  startOllama() {
    new import_obsidian6.Notice("[Vault Weaver] Starting Ollama\u2026");
    (0, import_child_process.exec)("ollama serve", (err) => {
      if (err && !err.message.includes("address already in use")) {
        new import_obsidian6.Notice(`[Vault Weaver] Ollama error: ${err.message.slice(0, 100)}`);
      }
    });
  }
  stopOllama() {
    const cmd = process.platform === "win32" ? "taskkill /F /IM ollama.exe" : "pkill -x ollama";
    (0, import_child_process.exec)(cmd, (err) => {
      if (err) {
        new import_obsidian6.Notice(`[Vault Weaver] Could not stop Ollama: ${err.message.slice(0, 100)}`);
      } else {
        new import_obsidian6.Notice("[Vault Weaver] Ollama stopped.");
        this.llmOffline = true;
        this.updateStatusBar();
      }
    });
  }
  // ── Popover lifecycle ──────────────────────────────────────────────────────
  onPopoverClosed() {
    var _a;
    (_a = this.openPopover) == null ? void 0 : _a.close();
    this.openPopover = null;
  }
  // ── Ollama ensure-running ──────────────────────────────────────────────────
  async ensureOllama() {
    try {
      const base = this.settings.llmBaseUrl.replace(/\/v1\/?$/, "");
      await (0, import_obsidian6.requestUrl)({ url: base, method: "GET", throw: false });
      new import_obsidian6.Notice("[Vault Weaver] Ollama is already running.");
    } catch (e) {
      this.startOllama();
    }
  }
  // ── Settings persistence ───────────────────────────────────────────────────
  async loadSettings() {
    var _a, _b, _c;
    const raw = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, (_a = raw == null ? void 0 : raw.settings) != null ? _a : {});
    const legacy = (_b = raw == null ? void 0 : raw.settings) == null ? void 0 : _b.conceptNodeExtraFrontmatter;
    if (typeof legacy === "string" && legacy.trim() && !((_c = raw == null ? void 0 : raw.settings) == null ? void 0 : _c.conceptNodeProperties)) {
      this.settings.conceptNodeProperties = legacy.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
        const colonIdx = line.indexOf(":");
        if (colonIdx === -1) return { key: line, value: "", enabled: true };
        return {
          key: line.slice(0, colonIdx).trim(),
          value: line.slice(colonIdx + 1).trim(),
          enabled: true
        };
      });
    }
  }
  async saveSettings() {
    await this.saveSettingsAndIndex();
    this.buildProcessor();
    this.updateStatusBar();
  }
  async saveSettingsAndIndex() {
    await this.index.save(this.settings);
  }
};
