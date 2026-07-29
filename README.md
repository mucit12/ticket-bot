# ticket-bot

Tự click **Đổi vé Fan Meeting** trên Chrome đang giữ session (LiveOps VNG).

## Cần cài (một lần)

1. **Node.js LTS** (≥ 18) — https://nodejs.org  
2. **Google Chrome**  
3. Cài dependency:

```powershell
npm install
npx playwright install chromium
```

## Chạy

```powershell
# Step 1 — mở Chrome debug, đăng nhập tay, giữ tab
npm run chrome

# Step 2 — run click bot
npm run click                  # 1 lần
npm run click -- 10            # 10 lần
npm run click -- 00:00 50      # hẹn 00:00, lặp 50
npm run click:dry              # không click debug tìm vị trí button
```