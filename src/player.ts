import { boot } from './ui/common/boot';

void boot().then(async () => {
  // M2a: chế độ xem thử 3D (index.html?dev=1). Vòng chơi đầy đủ ở M2b.
  if (new URLSearchParams(location.search).get('dev') === '1')
    (await import('./ui/player/devPreview')).startDevPreview();
});
