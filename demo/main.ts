import '@micropasts/linked-art-network';
import type { LinkedArtNetworkElement } from '@micropasts/linked-art-network';
import { ARCHAEOLOGICAL_EXCAVATION_BUNDLE, EUROPEAN_PAINTINGS_BUNDLE } from './datasets';
import gettyModernRaw from './getty-modern-1850-1930.jsonld?raw';

const GETTY_MODERN_BUNDLE = JSON.parse(gettyModernRaw) as Record<string, unknown>;

const explorer = document.getElementById('explorer') as LinkedArtNetworkElement;
const datasetSelect = document.getElementById('dataset-select') as HTMLSelectElement;
const pathSource = document.getElementById('path-source') as HTMLSelectElement;
const pathTarget = document.getElementById('path-target') as HTMLSelectElement;
const quickPaths = document.getElementById('quick-paths') as HTMLElement;
const btnFindPath = document.getElementById('btn-find-path') as HTMLButtonElement;
const btnTheme = document.getElementById('btn-theme') as HTMLButtonElement;
const dropzone = document.getElementById('dropzone') as HTMLDivElement;
const fileInput = document.getElementById('file-input') as HTMLInputElement;
const eventOutput = document.getElementById('event-output') as HTMLPreElement;

function logEvent(name: string, detail: unknown) {
  const line = `[${new Date().toLocaleTimeString()}] ${name}: ${JSON.stringify(detail).slice(0, 180)}`;
  eventOutput.textContent = `${line}\n${eventOutput.textContent ?? ''}`.slice(0, 1500);
}

function esc(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function populatePathSelectors() {
  const nodes = explorer.graph?.nodes ?? [];
  const groups: Array<{ type: string; title: string }> = [
    { type: 'HumanMadeObject', title: 'Objects' },
    { type: 'Person', title: 'People' },
    { type: 'Group', title: 'Groups & Institutions' },
    { type: 'Place', title: 'Places' },
    { type: 'Set', title: 'Collections' },
  ];

  const html = groups
    .map(({ type, title }) => {
      const items = nodes
        .filter((n) => n.type === type)
        .sort((a, b) => (b.metrics?.degree ?? 0) - (a.metrics?.degree ?? 0));
      if (items.length === 0) return '';
      const opts = items
        .map(
          (n) =>
            `<option value="${esc(n.id)}">${esc(n.label)} (${n.metrics?.degree ?? 0} links)</option>`,
        )
        .join('');
      return `<optgroup label="${esc(title)} (${items.length})">${opts}</optgroup>`;
    })
    .join('');

  pathSource.innerHTML = html;
  pathTarget.innerHTML = html;

  const objects = nodes.filter((n) => n.type === 'HumanMadeObject');
  if (objects.length >= 2) {
    pathSource.value = objects[0].id;
    pathTarget.value = objects[1].id;
  } else if (nodes.length >= 2) {
    pathSource.value = nodes[0].id;
    pathTarget.value = nodes[1].id;
  }

  // Build clickable suggested-path chips from top objects/actors
  const summary = explorer.graph?.summary;
  const chips: Array<{ from: string; to: string; label: string }> = [];
  if (objects.length >= 2) {
    chips.push({
      from: objects[0].id,
      to: objects[1].id,
      label: `${objects[0].label.slice(0, 24)} → ${objects[1].label.slice(0, 24)}`,
    });
  }
  if (objects.length >= 3) {
    chips.push({
      from: objects[0].id,
      to: objects[2].id,
      label: `${objects[0].label.slice(0, 24)} → ${objects[2].label.slice(0, 24)}`,
    });
  }
  const people = nodes
    .filter((n) => n.type === 'Person')
    .sort((a, b) => (b.metrics?.degree ?? 0) - (a.metrics?.degree ?? 0));
  if (people.length >= 2) {
    chips.push({
      from: people[0].id,
      to: people[1].id,
      label: `${people[0].label} → ${people[1].label}`,
    });
  }

  quickPaths.innerHTML = `
    <span style="color:var(--muted);font-weight:600">
      In this dataset: ${summary?.entityCounts.HumanMadeObject ?? 0} Objects ·
      ${summary?.entityCounts.Person ?? 0} People ·
      ${summary?.entityCounts.Group ?? 0} Groups ·
      ${summary?.entityCounts.Place ?? 0} Places
    </span>
    <span style="color:var(--muted)">| Try a path:</span>
    ${chips
      .map(
        (c, i) =>
          `<button type="button" data-chip-idx="${i}" style="font-size:12px;padding:3px 9px;cursor:pointer">${c.label}</button>`,
      )
      .join('')}
  `;

  quickPaths.querySelectorAll('[data-chip-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number((btn as HTMLElement).dataset.chipIdx);
      const chip = chips[idx];
      if (!chip) return;
      pathSource.value = chip.from;
      pathTarget.value = chip.to;
      explorer.findPath(chip.from, chip.to);
    });
  });
}

explorer.addEventListener('micropasts:graph-ready', (e) => {
  const detail = (e as CustomEvent).detail;
  logEvent('micropasts:graph-ready', detail);
  populatePathSelectors();
});

explorer.addEventListener('micropasts:select-entity', (e) => {
  const detail = (e as CustomEvent).detail;
  logEvent('micropasts:select-entity', { id: detail.node.id, label: detail.node.label, type: detail.node.type });
});

explorer.addEventListener('micropasts:select-edge', (e) => {
  const detail = (e as CustomEvent).detail;
  logEvent('micropasts:select-edge', { type: detail.edge.type, weight: detail.edge.weight });
});

explorer.addEventListener('micropasts:path-found', (e) => {
  const detail = (e as CustomEvent).detail;
  logEvent('micropasts:path-found', { found: detail.found, hops: detail.hops });
});

datasetSelect.addEventListener('change', () => {
  const val = datasetSelect.value;
  if (val === 'getty-modern') {
    explorer.setData(GETTY_MODERN_BUNDLE);
  } else if (val === 'archaeology') {
    explorer.setData(ARCHAEOLOGICAL_EXCAVATION_BUNDLE);
  } else {
    explorer.setData(EUROPEAN_PAINTINGS_BUNDLE);
  }
});

btnFindPath.addEventListener('click', () => {
  if (pathSource.value && pathTarget.value) {
    explorer.findPath(pathSource.value, pathTarget.value);
  }
});

btnTheme.addEventListener('click', () => {
  const current = explorer.getAttribute('theme');
  explorer.setAttribute('theme', current === 'dark' ? 'light' : 'dark');
});

async function handleFiles(files: FileList | null) {
  if (!files || files.length === 0) return;
  const loaded: Array<Record<string, unknown>> = [];
  for (const file of Array.from(files)) {
    try {
      const text = await file.text();
      loaded.push(JSON.parse(text) as Record<string, unknown>);
    } catch (err) {
      logEvent('file-error', { file: file.name, error: String(err) });
    }
  }
  if (loaded.length > 0) {
    explorer.setData(loaded);
  }
}

dropzone.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => void handleFiles(fileInput.files));
dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  void handleFiles(e.dataTransfer?.files ?? null);
});

// Load default dataset (live Getty Linked Art bundle)
explorer.setData(GETTY_MODERN_BUNDLE);
