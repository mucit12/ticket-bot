/**
 * =============================================================================
 * ticket-bot / click.mjs — tự click "Đổi vé Fan Meeting"
 * =============================================================================
 *
 * CẦN CÀI (một lần):
 *   1. Node.js LTS  (≥ 18)  https://nodejs.org
 *   2. Google Chrome (đã có sẵn trên máy là được)
 *   3. Trong thư mục ticket-bot:
 *        npm install
 *        npx playwright install chromium
 *      (playwright dùng để điều khiển Chrome qua CDP; Chromium của PW chỉ cần
 *       khi chạy codegen / script khác — tool click gắn vào Chrome thường)
 *
 * CHẠY:
 *   Terminal 1 — mở Chrome debug + login tay, giữ tab sự kiện:
 *        npm run chrome
 *        (hoặc: cd ticket-bot && npm run chrome)
 *
 *   Terminal 2 — click (Chrome kia vẫn mở):
 *        npm run click                         → 1 lần, bấm ngay
 *        npm run click -- 10                   → lặp 10 lần
 *        npm run click -- 00:00:00 50          → hẹn 00:00:00, lặp 50
 *        npm run click:dry                     → chỉ tìm nút, không click
 *
 * LƯU Ý:
 *   - Phải mở Chrome bằng `npm run chrome` (port 9222), không dùng Chrome thường.
 *   - Sau Đổi vé: nếu có popup thất bại → Esc tắt → click lại ngay (không delay).
 * =============================================================================
 */
import { chromium } from 'playwright';

const CDP = process.env.CDP || 'http://127.0.0.1:9222';
const URL = 'https://liveops.vnggames.com/san-ve-fanmeeting-buitruonglinh';
const argv = process.argv.slice(2);
const DRY_RUN = argv.includes('--dry');
const BUTTON_NAME = 'Đổi vé Fan Meeting';

const TIME_RE = /^\d{1,2}:\d{2}(:\d{2})?$/;

function flagValue(args, name) {
  const eq = args.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const idx = args.indexOf(name);
  if (idx !== -1) return args[idx + 1];
  return null;
}

function parseTimes(args) {
  const fromFlag = flagValue(args, '--times');
  if (fromFlag != null) {
    const n = Number(fromFlag);
    if (Number.isFinite(n) && n >= 1) return Math.floor(n);
  }
  if (process.env.TIMES) {
    const n = Number(process.env.TIMES);
    if (Number.isFinite(n) && n >= 1) return Math.floor(n);
  }
  for (const a of args) {
    if (a.startsWith('-')) continue;
    if (TIME_RE.test(a)) continue;
    if (/^\d+$/.test(a)) return Number(a);
  }
  return 1;
}

/** Hẹn giờ: --at=HH:mm[:ss] | --at HH:mm | argv trần "00:00" | env AT */
function parseAt(args) {
  const raw =
    flagValue(args, '--at') ||
    process.env.AT ||
    args.find((a) => !a.startsWith('-') && TIME_RE.test(a)) ||
    null;

  if (!raw) return null;
  if (!TIME_RE.test(raw)) {
    console.error('Sai giờ. Ví dụ: 00:00 hoặc 23:59:50');
    process.exit(1);
  }
  const [hh, mm, ss = '0'] = raw.split(':').map(Number);
  if (hh > 23 || mm > 59 || Number(ss) > 59) {
    console.error('Giờ không hợp lệ.');
    process.exit(1);
  }
  const target = new Date();
  target.setHours(hh, mm, Number(ss), 0);
  if (target.getTime() <= Date.now()) {
    target.setDate(target.getDate() + 1);
  }
  return target;
}

function formatDuration(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

async function waitUntil(target) {
  console.log(`Hẹn giờ: ${target.toLocaleString('vi-VN')}`);
  while (true) {
    const remain = target.getTime() - Date.now();
    if (remain <= 0) break;
    const sleep = Math.min(remain, remain > 60_000 ? 10_000 : remain > 5_000 ? 1_000 : 100);
    process.stdout.write(`\rChờ còn ${formatDuration(remain)}...   `);
    await new Promise((r) => setTimeout(r, sleep));
  }
  process.stdout.write('\n');
  console.log(`Đến giờ (${new Date().toLocaleTimeString('vi-VN')}) — bắt đầu click.`);
}

const TIMES = parseTimes(argv);
const AT = parseAt(argv);

console.log(`Args nhận được: ${JSON.stringify(argv)}`);
console.log(
  AT
    ? `Hẹn giờ bật: ${AT.toLocaleString('vi-VN')} | Lặp: ${TIMES}`
    : `Không hẹn giờ (bấm ngay) | Lặp: ${TIMES}`
);

async function highlight(locator) {
  await locator.evaluate((el) => {
    el.style.outline = '4px solid #ff0000';
    el.style.outlineOffset = '4px';
    el.style.boxShadow = '0 0 0 8px rgba(255,0,0,0.35)';
  });
}

const NOTICE_RE = /THÔNG BÁO|VÉ FAN MEETING ĐÃ HẾT/i;
const ASSEMBLING_RE = /đang ghép/i;

async function isVisibleText(page, re) {
  return page.getByText(re).first().isVisible().catch(() => false);
}

/** Sau click: chờ "đang ghép" hoặc popup thất bại. */
async function waitAfterExchangeClick(page, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  let sawAssembling = false;

  while (Date.now() < deadline) {
    if (await isVisibleText(page, NOTICE_RE)) {
      return { kind: 'notice', sawAssembling };
    }
    if (await isVisibleText(page, ASSEMBLING_RE)) {
      sawAssembling = true;
      // đang ghép — chờ hết rồi xem có notice không
      while (Date.now() < deadline && (await isVisibleText(page, ASSEMBLING_RE))) {
        // không sleep dài — poll nhanh
        await page.waitForTimeout(50);
      }
      if (await isVisibleText(page, NOTICE_RE)) {
        return { kind: 'notice', sawAssembling };
      }
      // hết "đang ghép", không có notice → coi như xong (thành công / trạng thái khác)
      return { kind: 'done', sawAssembling };
    }
    await page.waitForTimeout(30);
  }
  return { kind: 'timeout', sawAssembling };
}

/** Tắt popup bằng Escape — không delay sau đó. */
async function dismissNoticeByEsc(page) {
  const notice = page.getByText(NOTICE_RE).first();
  if (!(await notice.isVisible().catch(() => false))) return false;

  console.log('  Popup thông báo — Esc tắt...');
  await page.keyboard.press('Escape');

  // poll tắt nhanh, không chờ cố định
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    if (!(await notice.isVisible().catch(() => false))) {
      console.log('  Đã tắt popup (Esc).');
      return true;
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(20);
  }

  console.log('  Popup vẫn còn sau Esc.');
  return false;
}

async function main() {
  console.log(`Kết nối Chrome CDP: ${CDP}`);
  console.log(DRY_RUN ? 'Mode: DRY' : `Mode: CLICK × ${TIMES}`);

  let browser;
  try {
    browser = await chromium.connectOverCDP(CDP);
  } catch (e) {
    console.error('Không kết nối được Chrome. Chạy trước: npm run chrome');
    console.error(e.message);
    process.exit(1);
  }

  const context = browser.contexts()[0];
  if (!context) {
    console.error('Không thấy browser context. Mở lại: npm run chrome');
    process.exit(1);
  }

  let page =
    context.pages().find((p) => p.url().includes('liveops.vnggames.com')) ||
    context.pages().at(-1);

  if (!page) {
    page = await context.newPage();
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
  }

  console.log(`Dùng tab: ${page.url()}`);
  await page.bringToFront();

  const btn = page.getByRole('button', { name: BUTTON_NAME });
  try {
    await btn.waitFor({ state: 'visible', timeout: 30_000 });
  } catch {
    await page.screenshot({ path: `debug-no-button-${Date.now()}.png`, fullPage: true });
    console.error(`Không thấy nút "${BUTTON_NAME}".`);
    process.exit(1);
  }

  await btn.scrollIntoViewIfNeeded();

  if (DRY_RUN) {
    await highlight(btn);
    console.log('DRY → dừng, không click.');
  } else {
    if (AT) await waitUntil(AT);

    for (let i = 1; i <= TIMES; i++) {
      console.log(`\n===== Lần ${i}/${TIMES} =====`);
      await btn.waitFor({ state: 'visible', timeout: 15_000 });
      await btn.click({ force: true });
      console.log('  >>> ĐÃ CLICK ĐỔI VÉ <<<');

      const result = await waitAfterExchangeClick(page);
      if (result.sawAssembling) console.log('  Thấy trạng thái đang ghép.');

      if (result.kind === 'notice') {
        await dismissNoticeByEsc(page);
        // không delay — vòng sau click ngay
        continue;
      }

      if (result.kind === 'done') {
        console.log('  Ghép xong / không có popup thất bại.');
        // có thể đã thành công — vẫn cho lặp nếu còn times
        continue;
      }

      console.log('  Timeout chờ phản hồi sau click.');
    }
    await page.screenshot({ path: `after-click-${Date.now()}.png`, fullPage: true });
    console.log('\nĐã chụp after-click-*.png');
  }

  await browser.close();
  console.log('Xong (Chrome vẫn mở).');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
