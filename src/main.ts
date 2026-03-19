import { Notice, Plugin, requestUrl, setIcon } from "obsidian";
import { VaultWeaverSettings, DEFAULT_SETTINGS, VaultWeaverSettingTab } from "./settings.ts";
import { ConceptIndex } from "./concept-index.ts";
import { LlmClient } from "./llm-client.ts";
import { NodeWriter } from "./node-writer.ts";
import { Processor } from "./processor.ts";
import { WeaverPopover } from "./popover.ts";
import { exec } from "child_process";

export interface LogEntry {
  ts: number;
  msg: string;
  level: "info" | "warn" | "error";
}

interface BatteryManager extends EventTarget {
  charging: boolean;
}

export default class VaultWeaverPlugin extends Plugin {
  settings: VaultWeaverSettings = { ...DEFAULT_SETTINGS };

  index!: ConceptIndex;
  private processor!: Processor;
  private statusBarEl!: HTMLElement;
  private openPopover: WeaverPopover | null = null;
  isOnBattery = false;
  manuallyPaused = false;
  llmOffline = false;
  activityLog: LogEntry[] = [];

  async onload(): Promise<void> {
    await this.loadSettings();

    this.index = new ConceptIndex(this);
    await this.index.load();

    this.buildProcessor();

    // Status bar item — click to toggle popover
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
        (evt.currentTarget as HTMLElement).getBoundingClientRect(),
        this,
      );
      this.openPopover = popover;
      popover.open();
    });
    this.updateStatusBar();

    // Battery detection
    await this.initBatteryMonitor();
    // Start paused if on battery at vault open (user can Resume via popover)
    if (this.isOnBattery && this.settings.pauseOnBattery) {
      this.manuallyPaused = true;
      this.updateStatusBar();
    }

    // Background tick
    this.registerInterval(
      window.setInterval(() => {
        if (this.shouldProcess()) {
          void this.processor.tick().then(() => this.updateStatusBar());
        }
      }, this.settings.processingIntervalSec * 1000),
    );

    // ── Commands ──────────────────────────────────────────────────────────────

    this.addCommand({
      id: "vault-weaver-process-now",
      name: "Process one file now",
      callback: () => {
        void this.processor.tick().then(() => this.updateStatusBar());
      },
    });

    this.addCommand({
      id: "vault-weaver-rebuild-all",
      name: "Rebuild all concept nodes",
      callback: () => {
        void this.processor.rebuildAll();
      },
    });

    this.addCommand({
      id: "vault-weaver-clear-index",
      name: "Clear index",
      callback: async () => {
        this.index.clearIndex();
        await this.saveSettingsAndIndex();
        new Notice("[Vault Weaver] Index cleared.");
        this.updateStatusBar();
      },
    });

    this.addCommand({
      id: "vault-weaver-pause-resume",
      name: "Pause / Resume processing",
      callback: () => {
        this.manuallyPaused = !this.manuallyPaused;
        this.updateStatusBar();
        new Notice(
          this.manuallyPaused
            ? "[Vault Weaver] Processing paused."
            : "[Vault Weaver] Processing resumed.",
        );
      },
    });

    this.addCommand({
      id: "vault-weaver-ensure-ollama",
      name: "Ensure Ollama is running (start if offline)",
      callback: () => void this.ensureOllama(),
    });

    this.addCommand({
      id: "vault-weaver-start-ollama",
      name: "Start Ollama",
      callback: () => this.startOllama(),
    });

    this.addCommand({
      id: "vault-weaver-stop-ollama",
      name: "Stop Ollama",
      callback: () => this.stopOllama(),
    });

    // Settings tab
    this.addSettingTab(new VaultWeaverSettingTab(this.app, this));
  }

  async onunload(): Promise<void> {
    await this.saveSettingsAndIndex();
  }

  // ── Processor factory ──────────────────────────────────────────────────────

  private buildProcessor(): void {
    const client = new LlmClient(
      this.settings.llmBaseUrl.replace(/\/+$/, ""),
      this.settings.modelName,
      this.settings.extractionSystemPrompt,
      this.settings.summarySystemPrompt,
      this.settings.interConceptLinksPrompt,
    );
    const writer = new NodeWriter(this.app, this.settings.conceptsFolder);
    this.processor = new Processor(
      this.app,
      this.settings,
      this.index,
      client,
      writer,
      (offline: boolean) => {
        this.llmOffline = offline;
        this.updateStatusBar();
      },
      (msg: string, level: LogEntry["level"] = "info") => {
        const entry: LogEntry = { ts: Date.now(), msg, level };
        this.activityLog.push(entry);
        if (this.activityLog.length > 200) this.activityLog.shift();
        this.openPopover?.pushLogEntry(entry);
      },
    );
  }

  // ── Processing gate ────────────────────────────────────────────────────────

  private shouldProcess(): boolean {
    return (
      this.settings.enabled &&
      !this.manuallyPaused &&
      !(this.isOnBattery && this.settings.pauseOnBattery)
    );
  }

  // ── Status bar ─────────────────────────────────────────────────────────────

  updateStatusBar(): void {
    const stats = this.index.getStats();
    const tooltip = `${stats.fileCount} files indexed · ${stats.conceptCount} concepts`;

    let iconName: string;
    if (!this.settings.enabled) {
      iconName = "square";
    } else if (this.llmOffline) {
      iconName = "x-circle";
    } else if (this.manuallyPaused || (this.isOnBattery && this.settings.pauseOnBattery)) {
      iconName = "pause";
    } else {
      iconName = "cog";
    }

    this.statusBarEl.empty();
    const iconEl = this.statusBarEl.createEl("span", { cls: "wv-statusbar-icon" });
    setIcon(iconEl, iconName);
    this.statusBarEl.appendText(" Weaver");
    this.statusBarEl.setAttribute("aria-label", tooltip);
    this.statusBarEl.title = tooltip;
    this.openPopover?.refreshStatus();
  }

  // ── Battery monitor ────────────────────────────────────────────────────────

  private async initBatteryMonitor(): Promise<void> {
    try {
      const nav = navigator as unknown as {
        getBattery?: () => Promise<BatteryManager>;
      };
      if (typeof nav.getBattery !== "function") return;

      const battery = await nav.getBattery();
      this.isOnBattery = !battery.charging;
      this.updateStatusBar();

      battery.addEventListener("chargingchange", () => {
        this.isOnBattery = !battery.charging;
        this.updateStatusBar();
        if (this.isOnBattery && this.settings.pauseOnBattery) {
          new Notice("[Vault Weaver] Paused — on battery power.");
        } else if (!this.isOnBattery && this.settings.enabled && !this.manuallyPaused) {
          new Notice("[Vault Weaver] Resumed — plugged in.");
        }
      });
    } catch {
      // Battery API unavailable — proceed without power awareness
    }
  }

  // ── Ollama lifecycle ───────────────────────────────────────────────────────

  startOllama(): void {
    new Notice("[Vault Weaver] Starting Ollama…");
    exec("ollama serve", (err) => {
      if (err && !err.message.includes("address already in use")) {
        new Notice(`[Vault Weaver] Ollama error: ${err.message.slice(0, 100)}`);
      }
    });
  }

  stopOllama(): void {
    const cmd =
      process.platform === "win32"
        ? "taskkill /F /IM ollama.exe"
        : "pkill -x ollama";
    exec(cmd, (err) => {
      if (err) {
        new Notice(`[Vault Weaver] Could not stop Ollama: ${err.message.slice(0, 100)}`);
      } else {
        new Notice("[Vault Weaver] Ollama stopped.");
        this.llmOffline = true;
        this.updateStatusBar();
      }
    });
  }

  // ── Popover lifecycle ──────────────────────────────────────────────────────

  onPopoverClosed(): void {
    this.openPopover?.close();
    this.openPopover = null;
  }

  // ── Ollama ensure-running ──────────────────────────────────────────────────

  async ensureOllama(): Promise<void> {
    try {
      const base = this.settings.llmBaseUrl.replace(/\/v1\/?$/, "");
      await requestUrl({ url: base, method: "GET", throw: false });
      new Notice("[Vault Weaver] Ollama is already running.");
    } catch {
      this.startOllama();
    }
  }

  // ── Settings persistence ───────────────────────────────────────────────────

  async loadSettings(): Promise<void> {
    const raw = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, raw?.settings ?? {});

    // Migration: conceptNodeExtraFrontmatter (old string) → conceptNodeProperties
    const legacy = (raw?.settings as Record<string, unknown> | undefined)
      ?.conceptNodeExtraFrontmatter;
    if (typeof legacy === "string" && legacy.trim() && !raw?.settings?.conceptNodeProperties) {
      this.settings.conceptNodeProperties = legacy
        .split("\n")
        .map((l: string) => l.trim())
        .filter(Boolean)
        .map((line: string) => {
          const colonIdx = line.indexOf(":");
          if (colonIdx === -1) return { key: line, value: "", enabled: true };
          return {
            key: line.slice(0, colonIdx).trim(),
            value: line.slice(colonIdx + 1).trim(),
            enabled: true,
          };
        });
    }
  }

  async saveSettings(): Promise<void> {
    await this.saveSettingsAndIndex();
    // Rebuild processor in case URL / model changed
    this.buildProcessor();
    this.updateStatusBar();
  }

  async saveSettingsAndIndex(): Promise<void> {
    await this.index.save(this.settings);
  }
}
