import { armAudio } from './ui/common/audio';
import { boot } from './ui/common/boot';

// Laptop: âm bật sẵn ~30%, mở khóa ở lần bấm đầu tiên ("Vào chơi"); M để tắt (docs/06 mục 8).
armAudio(0.3);

void boot().then(async () => {
  // ?dev=1: bản chơi một máy với bot (không cần mạng); còn lại: vào phòng qua Firebase.
  if (new URLSearchParams(location.search).get('dev') === '1') (await import('./ui/player/dev')).startDev();
  else (await import('./ui/player/join')).startJoin();
});
