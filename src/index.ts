export * from './core/index';
export * from './exporters/index';
export * from './component/layout';
export { LinkedArtNetworkElement, registerLinkedArtNetwork } from './component/linked-art-network';

import { registerLinkedArtNetwork } from './component/linked-art-network';
registerLinkedArtNetwork();
