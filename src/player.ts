import { boot } from './ui/common/boot';

void boot().then(async () => {
  // ?dev=1: bản chơi một máy với bot (không cần mạng); còn lại: vào phòng qua Firebase.
  if (new URLSearchParams(location.search).get('dev') === '1') (await import('./ui/player/dev')).startDev();
  else (await import('./ui/player/join')).startJoin();
});
