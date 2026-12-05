import { boot } from './ui/common/boot';

void boot().then(async () => {
  // M2: bản chơi một máy với bot (index.html?dev=1). Nối Firebase ở M3.
  if (new URLSearchParams(location.search).get('dev') === '1') (await import('./ui/player/dev')).startDev();
});
