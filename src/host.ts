import { boot } from './ui/common/boot';

void boot().then(async () => (await import('./ui/host/host')).startHost());
