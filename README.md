# 平攤記帳（pingtan-ledger）

雙軌制平攤記帳系統的 Android 手機 App 版本，以 **PWA（漸進式網頁應用）** 打造：

- 📱 可安裝到 Android 主畫面，以獨立 App 視窗執行（無瀏覽器網址列）
- 💾 資料保存在手機本地（localStorage），關閉 App、重開機都不會消失
- 📴 安裝後離線可用（Service Worker 快取）
- 🚫 零外部依賴：不需要網路 CDN，圓餅圖以原生 Canvas 繪製

## 功能

- ⚙️ 自訂財務參數：捐款、房租、所得稅、牌照稅、燃料稅（月/年單位切換，年繳自動除以 12 平攤）
- ✏️ 每日流水帳：支出／收入／代墊三種類型，主分類＋子分類連動
  - 收入主分類含月薪、年終、考績、獎金、其他；年終／考績金額會自動除以 12，平均分攤到近 12 個月收入，避免單月獎金入帳被拉高
- 📊 總覽：當月可用收入、實際支出、結餘、待回收代墊款四張卡片
- 🍕 當月支出圓餅圖（含金額與百分比圖例）
- 🗓️ 月曆檢視：每日支出/收入/代墊圓點標記，點日期篩選明細
- 🤝 代墊款管理：自訂代號、快速銷帳
- 📅 全年大盤點預估
- 💾 資料備份匯出／匯入（JSON），換機不遺失

## 專案結構

```
pingtan-ledger/
├── index.html            # App 主頁面
├── app.css               # 手機優先樣式（底部分頁導覽）
├── app.js                # 全部邏輯（記帳、圖表、月曆、儲存、備份）
├── manifest.webmanifest  # PWA 安裝資訊（名稱、圖示、獨立視窗）
├── sw.js                 # Service Worker（離線快取）
├── icons/                # App 圖示（192/512/maskable）
└── make_icons.py         # 圖示產生腳本（python3 + Pillow）
```

## 安裝到 Android 手機

PWA 安裝需要 **HTTPS 或 localhost**，任選以下一種方式：

### 方式 A：部署到免費靜態網站（最簡單，推薦）

把整個資料夾部署到任一免費靜態空間（自帶 HTTPS）：

- **GitHub Pages**：把專案推上 GitHub → Settings → Pages 啟用
- **Netlify / Cloudflare Pages**：直接把資料夾拖進網頁後台

然後在手機 Chrome 開啟網址 → 右上角「⋮」選單 → **「加入主畫面」／「安裝應用程式」** → 完成。之後從主畫面圖示開啟，就是一個獨立、可離線使用的 App。

### 方式 B：區域網路測試（電腦與手機同一 Wi-Fi）

```bash
cd pingtan-ledger
python3 -m http.server 8080
```

手機 Chrome 開 `http://<電腦IP>:8080` 可先試用功能。
（注意：非 localhost 的 http 無法觸發「安裝」與離線功能，正式安裝請用方式 A。）

### 方式 C：打包成 APK（進階，可上架 Play 商店）

PWA 可用以下工具包成原生 APK/AAB，需要 Node.js 與 Android SDK：

```bash
# Bubblewrap（Google 官方 TWA 打包工具）
npm i -g @bubblewrap/cli
bubblewrap init --manifest https://你的網址/manifest.webmanifest
bubblewrap build        # 產出 app-release-signed.apk
```

或使用 [PWABuilder](https://www.pwabuilder.com/)：輸入部署後的網址，線上直接產生 APK 下載。

## 資料安全

所有帳目只存在手機瀏覽器的本地儲存中，不會上傳到任何伺服器。
清除瀏覽器資料會一併清除帳目，換機或重灌前請先到「設定 → 資料備份」匯出 JSON 備份檔。
