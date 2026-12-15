export const COMPONENT_STYLES = `
:host {
  --la-net-bg: #f8f7fc;
  --la-net-surface: #ffffff;
  --la-net-surface-alt: #f5f5f4;
  --la-net-border: #e7e5e4;
  --la-net-text: #120d1a;
  --la-net-text-muted: #57534e;
  --la-net-accent: #2c1f6d;
  --la-net-accent-hover: #211654;
  --la-net-link: #2c1f6d;
  --la-net-object: #0284c7;
  --la-net-person: #d97706;
  --la-net-group: #7c3aed;
  --la-net-place: #059669;
  --la-net-set: #db2777;
  --la-net-edge: #94a3b8;
  --la-net-edge-highlight: #2c1f6d;
  --la-net-focus: #2c1f6d;
  --la-net-radius: 12px;
  --la-net-font: "Public Sans", system-ui, -apple-system, sans-serif;

  display: block;
  font-family: var(--la-net-font);
  color: var(--la-net-text);
  background: var(--la-net-bg);
  border: 1px solid var(--la-net-border);
  border-radius: var(--la-net-radius);
  overflow: hidden;
  box-sizing: border-box;
}

:host([theme="dark"]) {
  --la-net-bg: #0f0c1a;
  --la-net-surface: #18132b;
  --la-net-surface-alt: #251d42;
  --la-net-border: #3c3163;
  --la-net-text: #f3f1fa;
  --la-net-text-muted: #c1b9d8;
  --la-net-accent: #5b48b8;
  --la-net-accent-hover: #6e5ad0;
  --la-net-link: #c4b5fd;
  --la-net-edge: #64748b;
  --la-net-edge-highlight: #c4b5fd;
  --la-net-focus: #c4b5fd;
}

@media (prefers-color-scheme: dark) {
  :host([theme="auto"]) {
    --la-net-bg: #0f0c1a;
    --la-net-surface: #18132b;
    --la-net-surface-alt: #251d42;
    --la-net-border: #3c3163;
    --la-net-text: #f3f1fa;
    --la-net-text-muted: #c1b9d8;
    --la-net-accent: #5b48b8;
    --la-net-accent-hover: #6e5ad0;
    --la-net-link: #c4b5fd;
    --la-net-edge: #64748b;
    --la-net-edge-highlight: #c4b5fd;
    --la-net-focus: #c4b5fd;
  }
}

*, *::before, *::after {
  box-sizing: border-box;
}

.shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 540px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background: var(--la-net-surface);
  border-bottom: 1px solid var(--la-net-border);
}

.toolbar-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.toolbar-spacer {
  flex: 1;
}

label.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}

select, input[type="search"], input[type="number"], button {
  font-family: inherit;
  font-size: 13px;
  border-radius: 6px;
  border: 1px solid var(--la-net-border);
  background: var(--la-net-surface);
  color: var(--la-net-text);
  padding: 5px 10px;
}

button {
  cursor: pointer;
  font-weight: 500;
  transition: background 0.15s ease, border-color 0.15s ease;
}

button:hover {
  background: var(--la-net-surface-alt);
}

button:focus-visible, select:focus-visible, input:focus-visible {
  outline: 2px solid var(--la-net-focus);
  outline-offset: 2px;
}

button.primary {
  background: var(--la-net-accent);
  color: #ffffff;
  border-color: var(--la-net-accent);
}

button.primary:hover {
  background: var(--la-net-accent-hover);
}

button.active {
  background: var(--la-net-accent);
  color: #ffffff;
  border-color: var(--la-net-accent);
}

.subbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 8px 14px;
  background: var(--la-net-surface-alt);
  border-bottom: 1px solid var(--la-net-border);
  font-size: 12px;
  color: var(--la-net-text-muted);
}

.workspace {
  display: grid;
  grid-template-columns: 1fr 340px;
  flex: 1;
  min-height: 440px;
  position: relative;
}

.workspace.no-drawer {
  grid-template-columns: 1fr;
}

.workspace.no-drawer .drawer {
  display: none;
}

@media (max-width: 820px) {
  .workspace {
    grid-template-columns: 1fr;
  }
}

.stage {
  position: relative;
  overflow: hidden;
  background: var(--la-net-bg);
  min-height: 420px;
  overscroll-behavior: contain;
}

canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
  touch-action: none;
  overscroll-behavior: contain;
}

canvas:active {
  cursor: grabbing;
}

.legend {
  position: absolute;
  left: 12px;
  bottom: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--la-net-surface);
  border: 1px solid var(--la-net-border);
  font-size: 11px;
  pointer-events: none;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.swatch {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
}

.stats-badge {
  position: absolute;
  right: 12px;
  bottom: 12px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--la-net-surface);
  border: 1px solid var(--la-net-border);
  font-size: 11px;
  color: var(--la-net-text-muted);
}

.zoom-controls {
  position: absolute;
  top: 12px;
  right: 12px;
  display: inline-flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px;
  border-radius: 8px;
  background: var(--la-net-surface);
  border: 1px solid var(--la-net-border);
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
}

.zoom-controls button {
  width: 30px;
  height: 28px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 600;
  border-radius: 6px;
}

.drawer {
  background: var(--la-net-surface);
  border-left: 1px solid var(--la-net-border);
  padding: 14px;
  overflow-y: auto;
  max-height: 620px;
}

.drawer h3 {
  margin: 0 0 6px 0;
  font-size: 16px;
  line-height: 1.3;
}

.pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px 0;
}

.pill {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--la-net-surface-alt);
  border: 1px solid var(--la-net-border);
  color: var(--la-net-text-muted);
}

.pill.bridge {
  background: #fef3c7;
  color: #92400e;
  border-color: #f59e0b;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  margin: 10px 0;
}

.metric-card {
  padding: 8px;
  border-radius: 8px;
  background: var(--la-net-surface-alt);
  text-align: center;
}

.metric-card .val {
  font-size: 15px;
  font-weight: 700;
  color: var(--la-net-text);
}

.metric-card .lbl {
  font-size: 10px;
  color: var(--la-net-text-muted);
  text-transform: uppercase;
}

.thumb {
  width: 100%;
  max-height: 180px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid var(--la-net-border);
  margin: 8px 0;
  cursor: zoom-in;
  transition: opacity 0.15s ease;
}

.thumb:hover {
  opacity: 0.92;
}

.lightbox-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(15, 23, 42, 0.82);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.lightbox-backdrop[hidden] {
  display: none;
}

.lightbox-dialog {
  position: relative;
  max-width: min(92vw, 960px);
  max-height: 90vh;
  background: var(--la-net-surface);
  border: 1px solid var(--la-net-border);
  border-radius: 12px;
  padding: 14px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lightbox-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 14px;
  font-weight: 600;
}

.lightbox-img {
  max-width: 100%;
  max-height: 76vh;
  object-fit: contain;
  border-radius: 8px;
  background: var(--la-net-bg);
}

.section-title {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--la-net-text-muted);
  margin: 14px 0 6px 0;
}

.list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.list-item {
  padding: 8px;
  border-radius: 8px;
  border: 1px solid var(--la-net-border);
  background: var(--la-net-surface-alt);
  font-size: 12px;
}

.list-item button.link-btn {
  border: none;
  background: none;
  padding: 0;
  color: var(--la-net-link);
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.list-item button.link-btn:hover {
  text-decoration: underline;
}

pre.json-snippet {
  background: var(--la-net-bg);
  border: 1px solid var(--la-net-border);
  border-radius: 6px;
  padding: 8px;
  font-size: 11px;
  overflow-x: auto;
  max-height: 180px;
}

.table-view {
  padding: 14px;
  overflow: auto;
  height: 100%;
  background: var(--la-net-surface);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

th, td {
  text-align: left;
  padding: 8px 10px;
  border-bottom: 1px solid var(--la-net-border);
}

th {
  background: var(--la-net-surface-alt);
  font-weight: 600;
  position: sticky;
  top: 0;
}

tr:hover td {
  background: var(--la-net-surface-alt);
}

.sr-status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}
`;
