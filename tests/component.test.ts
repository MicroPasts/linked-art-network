import { describe, expect, it, vi } from 'vitest';
import { LinkedArtNetworkElement, registerLinkedArtNetwork } from '../src/index';
import { EUROPEAN_PAINTINGS_BUNDLE } from '../demo/datasets';

describe('<linked-art-network> Web Component', () => {
  it('registers custom element and dispatches micropasts:graph-ready on setData', () => {
    registerLinkedArtNetwork();
    const el = document.createElement('linked-art-network') as LinkedArtNetworkElement;
    document.body.appendChild(el);

    const readySpy = vi.fn();
    el.addEventListener('micropasts:graph-ready', readySpy);

    el.setData(EUROPEAN_PAINTINGS_BUNDLE);

    expect(readySpy).toHaveBeenCalledTimes(1);
    expect(el.graph?.nodes.length).toBeGreaterThan(5);
    expect(el.shadowRoot?.querySelector('canvas')).not.toBeNull();
    el.remove();
  });

  it('dispatches micropasts:select-entity and renders inspector drawer', () => {
    registerLinkedArtNetwork();
    const el = document.createElement('linked-art-network') as LinkedArtNetworkElement;
    document.body.appendChild(el);
    el.setData(EUROPEAN_PAINTINGS_BUNDLE);

    const selectSpy = vi.fn();
    el.addEventListener('micropasts:select-entity', selectSpy);

    el.selectNode('http://vocab.getty.edu/ulan/500011051');
    expect(selectSpy).toHaveBeenCalledTimes(1);
    expect(selectSpy.mock.calls[0][0].detail.node.label).toBe('Rembrandt van Rijn');
    el.remove();
  });

  it('switches to WCAG-accessible table view', () => {
    registerLinkedArtNetwork();
    const el = document.createElement('linked-art-network') as LinkedArtNetworkElement;
    document.body.appendChild(el);
    el.setData(EUROPEAN_PAINTINGS_BUNDLE);

    el.setAttribute('view', 'table');
    const tables = el.shadowRoot?.querySelectorAll('table');
    expect(tables?.length).toBe(2);
    el.remove();
  });
});
