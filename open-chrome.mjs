/**
 * Mở Chrome với remote debugging để giữ session.
 * Đăng nhập tay trên cửa sổ này, rồi chạy: npm run click
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = process.env.CDP_PORT || '9222';
const URL = 'https://liveops.vnggames.com/san-ve-fanmeeting-buitruonglinh';
const userDataDir = path.join(os.tmpdir(), 'ticket-bot-chrome-profile');
fs.mkdirSync(userDataDir, { recursive: true });

const candidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
].filter(Boolean);

const chromePath = candidates.find((p) => fs.existsSync(p));
if (!chromePath) {
  console.error('Không tìm thấy chrome.exe. Set CHROME_PATH=... rồi chạy lại.');
  process.exit(1);
}

console.log(`Chrome: ${chromePath}`);
console.log(`Profile: ${userDataDir}`);
console.log(`CDP port: ${PORT}`);
console.log('Đăng nhập tay trên cửa sổ Chrome này, giữ tab mở → rồi chạy: npm run click\n');

const child = spawn(
  chromePath,
  [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    URL,
  ],
  { detached: true, stdio: 'ignore' }
);

child.unref();
console.log('Chrome đã mở. Có thể đóng terminal này.');
