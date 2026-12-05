import { loadFonts } from './fonts';
import { setText } from './icons';
import { t, type StringKey } from './strings.vi';
import './base.css';

/** Điền chữ cho mọi phần tử có data-str, nạp font rồi mới hiện trang. */
export async function boot(): Promise<void> {
  for (const el of document.querySelectorAll<HTMLElement>('[data-str]')) {
    setText(el, t(el.dataset.str as StringKey));
  }
  document.title = t('join.title');
  await loadFonts();
  document.body.classList.add('fonts-ready');
}
