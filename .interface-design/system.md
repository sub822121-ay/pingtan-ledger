# 平攤記帳 — 設計系統（帳本／存摺）

## 方向與感受
台灣存摺／手寫帳本：安靜、可靠、私密。紙感暖白底 × 郵局存摺墨綠 × 帳本紅綠語意。
拒絕的 defaults：Tailwind indigo SaaS 色、四張等大 metric 卡、emoji 當圖示（含 JS 動態字串）、每個區塊白卡描邊。

## Tokens（app.css :root，深色模式用 prefers-color-scheme 覆寫）
- 紙與墨：`--paper #f1eee7`（底）、`--surface #fcfbf7`（卡）、`--surface-raised`、`--field`（輸入框內凹，比卡面深）
- 文字四階：`--ink / --ink-2 / --ink-3 / --ink-4`
- 品牌：`--ledger #1a6353`（存摺墨綠，兼收入語意）、`--ledger-deep`、`--ledger-tint`
- 語意：`--debit #b5443c` 支出/赤字、`--credit`=墨綠 入帳、`--pending #96701d` 代墊/待回收（不用紫色）
- 結構：`--line`（rgba hairline）、`--lift`（1px ring + 軟陰影）

## 深度策略
淺色 = `--lift`（ring+軟陰影）單一策略，panel 無 border；深色 = 單一 ring 邊線。不混用。

## 階層與密度
- 4px 基準;page padding 14、panel padding 16、hero 20、清單列 11px 直向
- 總覽焦點 = hero 結餘 2rem/700/-0.02em,帳本雙細線（`.hero-rule`,上下 1px `--line`）;收支 1.125rem/600 成對;代墊為 `--pending-tint` 窄列
- panel h2 = 0.8125rem/600、letter-spacing .05em、`--ink-2`,無底線
- 所有金額 `font-variant-numeric: tabular-nums`

## Signature（維持這些,別退回 generic）
1. Header = 存摺封面墨綠帶（`--header-bg`,高度 48px+safe-area）
2. Hero 結餘欄的帳本雙細線
3. 流水帳存摺直欄:+/− 金額靠右、列間 hairline、無卡框
4. 代墊代號印章 chip（土黃描邊）;「已歸還」= 墨綠描邊章 `rotate(-4deg)`
5. 月曆:週日紅字、今日 = 墨綠實心圓、資料點用 debit/credit/pending 三色
6. 全年盤點平攤子項:dashed 縮排群組

## 元件紀錄
- primary-btn:墨綠底、13px pad、radius 10、active `--ledger-deep` + scale(.98)
- 單位切換:iOS segmented(`--field` 容器 pad 3px、active 白卡+ring、圓角 10/7 同心)
- 輸入框:`--field` 底 + `--line-strong` 邊,focus 轉 `--surface` + 墨綠 ring
- tab bar:inline SVG stroke 1.8 圖示;記帳 FAB 42px 墨綠圓,margin-top -18
- 圓餅圖 PIE_COLORS 以非語意色開頭（slate/terracotta/ochre…紅綠排最後）;切片描邊取 computed `--surface`
- 動效:transform/opacity only、<250ms、`cubic-bezier(0.23,1,0.32,1)`、prefers-reduced-motion 全關

## 維護注意
- JS 動態字串（badge、table-title）不放 emoji
- 改版後記得 bump `sw.js` 的 `CACHE_NAME`,否則已安裝 PWA 拿不到新版
- theme-color meta 有 light/dark 兩份 + manifest `theme_color #1a6353`
