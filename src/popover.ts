import { setIcon } from "obsidian";
import type VaultWeaverPlugin from "./main.ts";
import type { LogEntry } from "./main.ts";

export class WeaverPopover {
  private el: HTMLElement;
  private statusLineEl!: HTMLElement;
  private ollamaStatusEl!: HTMLElement;
  private logContainerEl!: HTMLElement;

  constructor(
    private readonly anchorRect: DOMRect,
    private readonly plugin: VaultWeaverPlugin,
  ) {
    this.el = document.body.createEl("div");
    this.el.addClass("vault-weaver-popover");
    this.applyStyles();
  }

  open(): void {
    this.render();

    // Dismiss on click outside — defer so the opening click doesn't immediately close
    setTimeout(() => {
      const handler = (e: MouseEvent) => {
        if (!this.el.contains(e.target as Node)) {
          this.plugin.onPopoverClosed();
        }
      };
      document.addEventListener("click", handler, { once: true });
    }, 0);
  }

  close(): void {
    this.el.remove();
  }

  // ── Live update API ────────────────────────────────────────────────────────

  refreshStatus(): void {
    if (!this.statusLineEl) return;
    this.statusLineEl.empty();
    this.buildStatusContent(this.statusLineEl);
  }

  pushLogEntry(entry: LogEntry): void {
    if (!this.logContainerEl) return;

    const empty = this.logContainerEl.querySelector(".wv-log-empty");
    empty?.remove();

    const row = this.buildLogRow(entry);
    this.logContainerEl.insertBefore(row, this.logContainerEl.firstChild);

    while (this.logContainerEl.children.length > 200) {
      this.logContainerEl.lastChild?.remove();
    }
  }

  // ── Rendering ──────────────────────────────────────────────────────────────

  private render(): void {
    this.el.empty();

    // Header (no close button — dismissed by clicking status bar or outside)
    const header = this.el.createEl("div", { cls: "wv-header" });
    const titleEl = header.createEl("span", { cls: "wv-title" });
    const titleIcon = titleEl.createEl("span", { cls: "wv-title-icon" });
    setIcon(titleIcon, "cog");
    titleEl.appendText(" Vault Weaver");

    // Status line
    this.statusLineEl = this.el.createEl("div", { cls: "wv-status" });
    this.buildStatusContent(this.statusLineEl);

    this.el.createEl("hr", { cls: "wv-divider" });

    // Controls row
    const controls = this.el.createEl("div", { cls: "wv-controls" });

    const pauseBtn = makeIconBtn(
      controls,
      this.plugin.manuallyPaused ? "play" : "pause",
      this.plugin.manuallyPaused ? "Resume" : "Pause",
      "wv-btn",
    );
    pauseBtn.addEventListener("click", () => {
      this.plugin.manuallyPaused = !this.plugin.manuallyPaused;
      this.plugin.updateStatusBar();
      // Update button in place
      pauseBtn.empty();
      iconBtnContent(pauseBtn, this.plugin.manuallyPaused ? "play" : "pause",
        this.plugin.manuallyPaused ? "Resume" : "Pause");
    });

    const enableBtn = makeIconBtn(
      controls,
      this.plugin.settings.enabled ? "power-off" : "power",
      this.plugin.settings.enabled ? "Disable" : "Enable",
      "wv-btn",
    );
    enableBtn.addEventListener("click", () => {
      this.plugin.settings.enabled = !this.plugin.settings.enabled;
      void this.plugin.saveSettings();
      enableBtn.empty();
      iconBtnContent(enableBtn, this.plugin.settings.enabled ? "power-off" : "power",
        this.plugin.settings.enabled ? "Disable" : "Enable");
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

  private buildStatusContent(el: HTMLElement): void {
    const stats = this.plugin.index.getStats();
    el.appendText(`${this.getStateLabel()} · ${stats.fileCount} files · ${stats.conceptCount} nodes · `);

    this.ollamaStatusEl = el.createEl("span", { cls: "wv-ollama-status" });
    this.updateOllamaStatus();
  }

  private updateOllamaStatus(): void {
    if (!this.ollamaStatusEl) return;
    this.ollamaStatusEl.empty();

    if (this.plugin.llmOffline) {
      const iconEl = this.ollamaStatusEl.createEl("span", { cls: "wv-ollama-icon wv-ollama-offline" });
      setIcon(iconEl, "wifi-off");
      this.ollamaStatusEl.appendText(" offline");
      const startBtn = this.ollamaStatusEl.createEl("button", { cls: "wv-ollama-start-btn" });
      const startIcon = startBtn.createEl("span");
      setIcon(startIcon, "play-circle");
      startBtn.appendText(" Start");
      startBtn.addEventListener("click", () => void this.plugin.ensureOllama());
    } else {
      const iconEl = this.ollamaStatusEl.createEl("span", { cls: "wv-ollama-icon wv-ollama-running" });
      setIcon(iconEl, "wifi");
      this.ollamaStatusEl.appendText(" running");
    }
  }

  private buildLogRow(entry: LogEntry): HTMLElement {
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

  private getStateLabel(): string {
    if (!this.plugin.settings.enabled) return "Disabled";
    if (this.plugin.llmOffline) return "LLM offline";
    if (this.plugin.manuallyPaused) return "Paused";
    if (this.plugin.isOnBattery && this.plugin.settings.pauseOnBattery) return "Paused (battery)";
    return "Active";
  }

  // ── Styles ─────────────────────────────────────────────────────────────────

  private applyStyles(): void {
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
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function iconBtnContent(btn: HTMLElement, iconName: string, label: string): void {
  const iconSpan = btn.createEl("span");
  setIcon(iconSpan, iconName);
  btn.appendText(" " + label);
}

function makeIconBtn(
  parent: HTMLElement,
  iconName: string,
  label: string,
  cls: string,
): HTMLButtonElement {
  const btn = parent.createEl("button", { cls }) as HTMLButtonElement;
  iconBtnContent(btn, iconName, label);
  return btn;
}
