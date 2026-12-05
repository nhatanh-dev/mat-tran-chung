import { armAudio } from './ui/common/audio';
import { boot } from './ui/common/boot';

// Máy chiếu: âm bật mặc định, mở khóa khi MC bấm nút đầu tiên (docs/06 mục 8).
armAudio(0.6);

void boot().then(async () => (await import('./ui/host/host')).startHost());
