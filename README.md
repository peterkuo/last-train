# Last Train（精準停車）

極簡懷舊電車精準停車小遊戲（極簡懷舊小遊戲系列 `#15`）。

## 特色
- 7 段主控桿（`B3..B1` 煞車、`N` 滑行、`P1..P3` 加速）與鍵盤 `← / → / Space` 控制
- 三座車站連續挑戰（含平路、下坡、上坡與速限扣分機制）與 S/A/B/C/D 精準評級
- GEO（極簡幾何）與 LCD（單色掌機）雙主題一鍵切換
- Web Audio 合成推桿與到站提示音（可靜音、`pagehide` 自動釋放）
- 支援 18 種語言、PWA 安裝、與單檔離線 `offline.html` 下載

## 本機開發與驗證
```bash
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/state-test.mjs
node tools/verify.mjs
```

## 授權
MIT License © 2026 TaiOne
