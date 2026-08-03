"use strict";

// ===== 分類資料結構 =====
const categories = {
    "支出": {
        "食": ["三餐", "飲料/點心", "食材超市"],
        "衣": ["服飾", "鞋子", "配件"],
        "行": ["交通費", "油資/車資", "維修保養"],
        "住": ["水電瓦斯", "日用品"],
        "育": ["書籍雜誌", "線上課程", "教材教具"],
        "樂": ["朋友聚餐", "旅遊/住宿", "串流娛樂", "喜劇/表演", "運動"],
        "固定與給予": ["親友禮金", "醫療保險"]
    },
    "收入": {
        "月薪": [],
        "年終": [],
        "考績": [],
        "獎金": [],
        "其他": []
    },
    "代墊": {
        "代墊帳款": ["代墊墊款"]
    }
};

// 這些主分類輸入後不計入當月全額，而是除以 12 平攤到近 12 個月的收入
const AMORTIZED_INCOME_CATS = ["年終", "考績"];

const SETTING_FIELDS = [
    { key: "donation", id: "cfg-donation" },
    { key: "rent", id: "cfg-rent" },
    { key: "incomeTax", id: "cfg-income-tax" },
    { key: "licenseTax", id: "cfg-license-tax" },
    { key: "fuelTax", id: "cfg-fuel-tax" }
];

const STORAGE_TX = "pl.transactions.v1";
const STORAGE_SETTINGS = "pl.settings.v1";

const PIE_COLORS = ["#56718f", "#c07850", "#bd8a2f", "#8f6494", "#7d9161", "#bc4a41", "#2f7a63", "#8b8577"];

// ===== 日期輔助 =====
function pad2(n) { return n.toString().padStart(2, "0"); }

function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function getCurrentYearMonth() {
    return getTodayStr().slice(0, 7);
}

function formatMonthLabel(ym) {
    const [y, m] = ym.split("-");
    return `${y}年${parseInt(m, 10)}月`;
}

function shiftMonth(ym, delta) {
    let [y, m] = ym.split("-").map(Number);
    m += delta;
    while (m > 12) { m -= 12; y += 1; }
    while (m < 1) { m += 12; y -= 1; }
    return `${y}-${pad2(m)}`;
}

function ymToIndex(ym) {
    const [y, m] = ym.split("-").map(Number);
    return y * 12 + (m - 1);
}

// 年終／考績等平攤類收入：整筆金額除以 12，分攤到自輸入當月起的近 12 個月
function getAmortizedIncomeForMonth(ym) {
    const targetIdx = ymToIndex(ym);
    return transactions
        .filter(t => t.type === "收入" && t.date && AMORTIZED_INCOME_CATS.includes(t.mainCat))
        .reduce((sum, t) => {
            const startIdx = ymToIndex(t.date.slice(0, 7));
            const diff = targetIdx - startIdx;
            return (diff >= 0 && diff < 12) ? sum + t.amount / 12 : sum;
        }, 0);
}

// ===== 全域狀態 =====
let transactions = [];
let units = {
    rent: "month",
    incomeTax: "year",
    licenseTax: "year",
    fuelTax: "year"
};
let selectedMonth = getCurrentYearMonth();
let selectedDay = null;
let currentPage = "overview";

// ===== 本地儲存 =====
function saveTransactions() {
    localStorage.setItem(STORAGE_TX, JSON.stringify(transactions));
}

function saveSettings() {
    const data = { units: units, values: {} };
    SETTING_FIELDS.forEach(f => {
        data.values[f.key] = document.getElementById(f.id).value;
    });
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(data));
}

function loadState() {
    try {
        const tx = JSON.parse(localStorage.getItem(STORAGE_TX) || "[]");
        if (Array.isArray(tx)) transactions = tx;
    } catch (e) { transactions = []; }

    try {
        const s = JSON.parse(localStorage.getItem(STORAGE_SETTINGS) || "null");
        if (s) {
            if (s.units) units = Object.assign({}, units, s.units);
            if (s.values) {
                SETTING_FIELDS.forEach(f => {
                    if (s.values[f.key] !== undefined) {
                        document.getElementById(f.id).value = s.values[f.key];
                    }
                });
            }
        }
    } catch (e) { /* 保留預設值 */ }
}

function onSettingChanged() {
    saveSettings();
    updateSystem();
}

// ===== 分頁切換 =====
function showPage(name) {
    currentPage = name;
    ["overview", "detail", "add", "reimburse", "settings"].forEach(p => {
        document.getElementById("page-" + p).classList.toggle("hidden", p !== name);
        document.getElementById("tab-" + p).classList.toggle("active", p === name);
    });
    // 月份導覽只在總覽 / 明細頁顯示
    document.getElementById("month-bar").classList.toggle("hidden", name !== "overview" && name !== "detail");
    window.scrollTo(0, 0);
}

// ===== Toast =====
let toastTimer = null;
function showToast(msg) {
    const el = document.getElementById("toast");
    el.innerText = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2200);
}

// ===== 單位切換 =====
function setUnit(key, unit) {
    units[key] = unit;
    syncUnitButtons();
    saveSettings();
    updateSystem();
}

function syncUnitButtons() {
    Object.keys(units).forEach(key => {
        const mBtn = document.getElementById(`unit-${key}-month`);
        const yBtn = document.getElementById(`unit-${key}-year`);
        if (!mBtn || !yBtn) return;
        mBtn.classList.toggle("active", units[key] === "month");
        yBtn.classList.toggle("active", units[key] === "year");
    });
}

// ===== 月份導覽 =====
function syncMonthUI() {
    document.getElementById("month-label").innerText = formatMonthLabel(selectedMonth);
    document.getElementById("month-picker").value = selectedMonth;

    const current = getCurrentYearMonth();
    const badge = document.getElementById("month-status-badge");
    if (selectedMonth < current) {
        badge.innerText = "已結算";
        badge.className = "badge done";
    } else if (selectedMonth === current) {
        badge.innerText = "進行中";
        badge.className = "badge now";
    } else {
        badge.innerText = "未來";
        badge.className = "badge";
    }
}

function changeMonth(delta) {
    selectedMonth = shiftMonth(selectedMonth, delta);
    selectedDay = null;
    updateSystem();
}

function jumpToThisMonth() {
    selectedMonth = getCurrentYearMonth();
    selectedDay = null;
    updateSystem();
}

function openMonthPicker() {
    const picker = document.getElementById("month-picker");
    if (picker.showPicker) {
        try { picker.showPicker(); return; } catch (e) { /* fall through */ }
    }
    picker.focus();
    picker.click();
}

function onMonthPicked(value) {
    if (!value) return;
    selectedMonth = value;
    selectedDay = null;
    updateSystem();
}

function selectDay(dateStr) {
    selectedDay = (selectedDay === dateStr) ? null : dateStr;
    updateSystem();
}

function clearDayFilter() {
    selectedDay = null;
    updateSystem();
}

// ===== 表單連動選單 =====
function updateCategories() {
    const type = document.getElementById("form-type").value;
    const isSplit = document.getElementById("form-split") && document.getElementById("form-split").checked;
    
    // Toggle UI elements
    document.getElementById("split-checkbox-container").classList.toggle("hidden", type !== "代墊");
    const showSplit = type === "代墊" && isSplit;
    document.getElementById("split-fields").classList.toggle("hidden", !showSplit);
    
    const amountLabel = document.getElementById("amount-label");
    if (amountLabel && amountLabel.childNodes.length > 0) {
        amountLabel.childNodes[0].nodeValue = showSplit ? "總付款金額\n                        " : "金額\n                        ";
    }
    
    const mainCatSelect = document.getElementById("form-main-cat");
    mainCatSelect.innerHTML = "";

    const catType = showSplit ? "支出" : type;
    Object.keys(categories[catType]).forEach(cat => {
        const opt = document.createElement("option");
        opt.value = cat;
        opt.innerText = cat;
        mainCatSelect.appendChild(opt);
    });
    updateSubCategories();

    document.getElementById("code-field-container").classList.toggle("hidden", type !== "代墊");
}

function updateSubCategories() {
    const type = document.getElementById("form-type").value;
    const mainCat = document.getElementById("form-main-cat").value;
    const subCatSelect = document.getElementById("form-sub-cat");
    subCatSelect.innerHTML = "";

    const subs = categories[type][mainCat] || [];
    if (subs.length === 0) {
        const opt = document.createElement("option");
        opt.value = "-";
        opt.innerText = "無子分類";
        subCatSelect.appendChild(opt);
    } else {
        subs.forEach(sub => {
            const opt = document.createElement("option");
            opt.value = sub;
            opt.innerText = sub;
            subCatSelect.appendChild(opt);
        });
    }
    if (typeof calculateSplit === "function") calculateSplit();
    if (typeof updateBudgetInfo === "function") updateBudgetInfo();
}

function calculateSplit() {
    const amountEl = document.getElementById("form-amount");
    const ownEl = document.getElementById("form-split-own");
    const othersEl = document.getElementById("split-others-amount");
    if (!amountEl || !ownEl || !othersEl) return;
    
    const total = parseInt(amountEl.value, 10) || 0;
    const own = parseInt(ownEl.value, 10) || 0;
    const others = Math.max(0, total - own);
    othersEl.innerText = `$${others.toLocaleString()}`;
}

// ===== 查詢 =====
function getMonthTransactions() {
    return transactions.filter(t => t.type !== "代墊" && t.date && t.date.slice(0, 7) === selectedMonth);
}

function getVisibleTableTransactions() {
    let list = getMonthTransactions();
    if (selectedDay) {
        list = list.filter(t => t.date === selectedDay);
    }
    return list;
}

// ===== 核心運算與畫面更新 =====
function updateSystem() {
    const val = id => parseInt(document.getElementById(id).value, 10) || 0;

    const monthlyDonation = val("cfg-donation");
    const rawRent = val("cfg-rent");
    const rawIncomeTax = val("cfg-income-tax");
    const rawLicenseTax = val("cfg-license-tax");
    const rawFuelTax = val("cfg-fuel-tax");

    const toMonthly = (raw, unit) => unit === "year" ? raw / 12 : raw;
    const toAnnual = (raw, unit) => unit === "year" ? raw : raw * 12;

    const monthlyRent = toMonthly(rawRent, units.rent);
    const monthlyIncomeTax = toMonthly(rawIncomeTax, units.incomeTax);
    const monthlyLicenseTax = toMonthly(rawLicenseTax, units.licenseTax);
    const monthlyFuelTax = toMonthly(rawFuelTax, units.fuelTax);

    const annualRent = toAnnual(rawRent, units.rent);
    const annualIncomeTax = toAnnual(rawIncomeTax, units.incomeTax);
    const annualLicenseTax = toAnnual(rawLicenseTax, units.licenseTax);
    const annualFuelTax = toAnnual(rawFuelTax, units.fuelTax);

    const monthlyTaxRentReserve = Math.round(monthlyRent + monthlyIncomeTax + monthlyLicenseTax + monthlyFuelTax);

    const baseIncome = -monthlyDonation - monthlyTaxRentReserve;

    const monthTx = getMonthTransactions();

    const amortizedIncome = getAmortizedIncomeForMonth(selectedMonth);

    const extraIncome = monthTx
        .filter(t => t.type === "收入" && !AMORTIZED_INCOME_CATS.includes(t.mainCat))
        .reduce((sum, t) => sum + t.amount, 0);

    const totalMonthlyIncome = Math.round(baseIncome + extraIncome + amortizedIncome);

    const totalMonthlyExpense = monthTx
        .filter(t => t.type === "支出")
        .reduce((sum, t) => sum + t.amount, 0);

    const activeReimburse = transactions
        .filter(t => t.type === "代墊" && !t.reimbursed)
        .reduce((sum, t) => sum + t.amount, 0);

    const monthlyBalance = totalMonthlyIncome - totalMonthlyExpense;

    document.getElementById("card-income").innerText = `$${totalMonthlyIncome.toLocaleString()}`;
    document.getElementById("card-expense").innerText = `$${totalMonthlyExpense.toLocaleString()}`;

    const balanceCard = document.getElementById("card-balance");
    balanceCard.innerText = `$${monthlyBalance.toLocaleString()}`;
    balanceCard.className = monthlyBalance < 0 ? "hero-value deficit" : "hero-value";

    document.getElementById("card-reimburse").innerText = `$${activeReimburse.toLocaleString()}`;

    const estYearIncome = Math.round((extraIncome + amortizedIncome) * 12);
    const estYearExpense = Math.round((totalMonthlyExpense * 12) + (monthlyDonation * 12) + annualRent + annualIncomeTax + annualLicenseTax + annualFuelTax);
    const estYearBalance = estYearIncome - estYearExpense;

    document.getElementById("year-income").innerText = `$${estYearIncome.toLocaleString()}`;
    document.getElementById("year-expense").innerText = `$${estYearExpense.toLocaleString()}`;
    document.getElementById("year-rent").innerText = `$${Math.round(annualRent).toLocaleString()}`;
    document.getElementById("year-income-tax").innerText = `$${Math.round(annualIncomeTax).toLocaleString()}`;
    document.getElementById("year-license-tax").innerText = `$${Math.round(annualLicenseTax).toLocaleString()}`;
    document.getElementById("year-fuel-tax").innerText = `$${Math.round(annualFuelTax).toLocaleString()}`;
    const yearBalanceEl = document.getElementById("year-balance");
    yearBalanceEl.innerText = `$${estYearBalance.toLocaleString()}`;
    yearBalanceEl.className = estYearBalance >= 0 ? "green" : "red";

    syncMonthUI();
    renderTxList(monthlyDonation, monthlyTaxRentReserve, amortizedIncome);
    renderReimburseList();
    renderChart(monthTx.filter(t => t.type === "支出"));
    renderCalendar();
    if (typeof updateBudgetInfo === "function") updateBudgetInfo();
}

// ===== 流水帳清單 =====
function renderTxList(monthlyDonation, monthlyTaxRentReserve, amortizedIncome) {
    const listEl = document.getElementById("tx-list");
    listEl.innerHTML = "";

    let title = `${formatMonthLabel(selectedMonth)} 日常明細`;
    if (selectedDay) {
        const d = selectedDay.split("-")[2];
        title += `（${parseInt(d, 10)}日）`;
    }
    document.getElementById("table-title").innerText = title;

    const chip = document.getElementById("day-filter-chip");
    if (selectedDay) {
        chip.classList.remove("hidden");
        document.getElementById("day-filter-text").innerText = `目前只顯示 ${selectedDay} 的紀錄`;
    } else {
        chip.classList.add("hidden");
    }

    // 未做日期篩選時，顯示系統自動生成項目
    if (!selectedDay) {
        listEl.innerHTML += `
            <div class="tx-item auto">
                <div class="tx-main">
                    <div class="tx-cat red">[系統自動] 稅費房租平攤</div>
                    <div class="tx-memo">房租＋所得稅＋牌照稅＋燃料稅，年繳自動平攤</div>
                </div>
                <span class="tx-amt red">-$${monthlyTaxRentReserve.toLocaleString()}</span>
            </div>
            <div class="tx-item auto">
                <div class="tx-main">
                    <div class="tx-cat red">[系統自動] 固定與給予</div>
                    <div class="tx-memo">每月固定扣除（自訂捐款）</div>
                </div>
                <span class="tx-amt red">-$${monthlyDonation.toLocaleString()}</span>
            </div>
            ${amortizedIncome > 0 ? `
            <div class="tx-item auto">
                <div class="tx-main">
                    <div class="tx-cat green">[系統自動] 年終／考績平攤收入</div>
                    <div class="tx-memo">年終／考績金額已除以 12，平均分攤到近 12 個月</div>
                </div>
                <span class="tx-amt green">+$${Math.round(amortizedIncome).toLocaleString()}</span>
            </div>` : ""}
        `;
    }

    const visible = getVisibleTableTransactions()
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date));

    if (visible.length === 0) {
        listEl.innerHTML += `<div class="placeholder">這段期間沒有手動輸入的紀錄</div>`;
        return;
    }

    visible.forEach(t => {
        const isIncome = t.type === "收入";
        const color = isIncome ? "green" : "red";
        const sub = t.subCat ? ` - ${t.subCat}` : "";
        const isAmortized = isIncome && AMORTIZED_INCOME_CATS.includes(t.mainCat);
        const memo = isAmortized
            ? `${t.memo ? t.memo + "・" : ""}已平攤至近 12 個月，每月 +$${Math.round(t.amount / 12).toLocaleString()}`
            : (t.memo || "-");
        listEl.innerHTML += `
            <div class="tx-item">
                <div class="tx-main">
                    <div class="tx-cat">${t.mainCat}${sub}</div>
                    <div class="tx-memo">${memo}</div>
                    <div class="tx-date">${t.date} · ${t.type}</div>
                </div>
                <span class="tx-amt ${color}">${isIncome ? "+" : "-"}$${t.amount.toLocaleString()}</span>
                <button class="tx-del" onclick="deleteTx(${t.id})">刪除</button>
            </div>
        `;
    });
}

// ===== 代墊款 =====
function renderReimburseList() {
    const list = document.getElementById("reimburse-list");
    const select = document.getElementById("reimburse-select");
    list.innerHTML = "";
    select.innerHTML = `<option value="">選擇代墊代號...</option>`;

    const items = transactions.filter(t => t.type === "代墊").slice().sort((a, b) => b.date.localeCompare(a.date));
    if (items.length === 0) {
        list.innerHTML = `<div class="placeholder">目前沒有代墊中的款項</div>`;
        return;
    }

    items.forEach(t => {
        const codeLabel = t.code || "未編號";
        list.innerHTML += `
            <div class="reimburse-item ${t.reimbursed ? "done" : ""}">
                <div>
                    <div class="r-title"><span class="code">${codeLabel}</span>${t.memo || "未命名代墊"}</div>
                    <div class="r-sub">${t.date} · 金額 <b>$${t.amount.toLocaleString()}</b></div>
                </div>
                ${t.reimbursed
                    ? `<span class="done-tag">已歸還</span>`
                    : `<button class="resolve-btn" onclick="resolveReimburse(${t.id})">核銷</button>`}
            </div>
        `;

        if (!t.reimbursed) {
            const opt = document.createElement("option");
            opt.value = t.id;
            opt.innerText = `${codeLabel} - $${t.amount.toLocaleString()}${t.memo ? "（" + t.memo + "）" : ""}`;
            select.appendChild(opt);
        }
    });
}

function resolveSelectedReimburse() {
    const select = document.getElementById("reimburse-select");
    const id = parseInt(select.value, 10);
    if (!id) {
        showToast("請先選擇要核銷的代墊代號");
        return;
    }
    resolveReimburse(id);
}

function resolveReimburse(id) {
    const target = transactions.find(t => t.id === id);
    if (target) {
        target.reimbursed = true;
        saveTransactions();
        updateSystem();
        showToast("已核銷 ✅");
    }
}

// ===== 圓餅圖（原生 Canvas 繪製，離線可用） =====
function renderChart(expenseData) {
    const canvas = document.getElementById("expenseChart");
    const ctx = canvas.getContext("2d");
    const legendEl = document.getElementById("chart-legend");
    const placeholder = document.getElementById("chart-placeholder");

    const map = {};
    expenseData.forEach(t => {
        map[t.mainCat] = (map[t.mainCat] || 0) + t.amount;
    });

    const labels = Object.keys(map);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    legendEl.innerHTML = "";

    if (labels.length === 0) {
        placeholder.classList.remove("hidden");
        canvas.parentElement.classList.add("hidden");
        return;
    }
    placeholder.classList.add("hidden");
    canvas.parentElement.classList.remove("hidden");

    const total = labels.reduce((s, k) => s + map[k], 0);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const r = canvas.width / 2 - 10;

    let start = -Math.PI / 2;
    labels.forEach((label, i) => {
        const angle = (map[label] / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, start, start + angle);
        ctx.closePath();
        ctx.fillStyle = PIE_COLORS[i % PIE_COLORS.length];
        ctx.fill();
        ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue("--surface").trim() || "#fcfbf7";
        ctx.lineWidth = 3;
        ctx.stroke();
        start += angle;
    });

    // 圖例（含金額與百分比）
    labels
        .map((label, i) => ({ label, value: map[label], color: PIE_COLORS[i % PIE_COLORS.length] }))
        .sort((a, b) => b.value - a.value)
        .forEach(item => {
            const pct = ((item.value / total) * 100).toFixed(1);
            legendEl.innerHTML += `
                <div class="legend-item">
                    <span class="dot" style="background:${item.color}"></span>
                    <span>${item.label}</span>
                    <span class="amt">$${item.value.toLocaleString()}</span>
                    <span class="pct">${pct}%</span>
                </div>
            `;
        });
}

// ===== 月曆 =====
function renderCalendar() {
    const container = document.getElementById("calendar-grid");
    container.innerHTML = "";

    const [y, m] = selectedMonth.split("-").map(Number);
    const firstDay = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    const startWeekday = firstDay.getDay();
    const today = getTodayStr();

    ["日", "一", "二", "三", "四", "五", "六"].forEach(w => {
        const el = document.createElement("div");
        el.className = "cal-week";
        el.innerText = w;
        container.appendChild(el);
    });

    for (let i = 0; i < startWeekday; i++) {
        container.appendChild(document.createElement("div"));
    }

    const dayMap = {};
    transactions.filter(t => t.date && t.date.slice(0, 7) === selectedMonth).forEach(t => {
        if (!dayMap[t.date]) dayMap[t.date] = { expense: 0, income: 0, reimburse: 0 };
        if (t.type === "支出") dayMap[t.date].expense += t.amount;
        else if (t.type === "收入") dayMap[t.date].income += t.amount;
        else if (t.type === "代墊") dayMap[t.date].reimburse += t.amount;
    });

    for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${y}-${pad2(m)}-${pad2(d)}`;
        const isToday = dateStr === today;
        const isSelected = dateStr === selectedDay;
        const info = dayMap[dateStr];

        const cell = document.createElement("button");
        cell.type = "button";
        cell.onclick = () => selectDay(dateStr);
        cell.className = `cal-day${isToday ? " today" : ""}${isSelected ? " selected" : ""}`;

        let dots = "";
        if (info) {
            if (info.expense > 0) dots += `<span class="dot dot-exp"></span>`;
            if (info.income > 0) dots += `<span class="dot dot-inc"></span>`;
            if (info.reimburse > 0) dots += `<span class="dot dot-re"></span>`;
        }

        cell.innerHTML = `<span>${d}</span><div class="cal-dots">${dots}</div>`;
        container.appendChild(cell);
    }
}

// ===== 刪除帳目 =====
function deleteTx(id) {
    if (!confirm("確定要刪除這筆紀錄嗎？")) return;
    transactions = transactions.filter(t => t.id !== id);
    saveTransactions();
    updateSystem();
    showToast("已刪除");
}

// ===== 備份 / 還原 =====
function exportData() {
    const data = {
        app: "pingtan-ledger",
        version: 1,
        exportedAt: new Date().toISOString(),
        settings: JSON.parse(localStorage.getItem(STORAGE_SETTINGS) || "null"),
        transactions: transactions
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `平攤記帳備份-${getTodayStr()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    document.getElementById("backup-msg").innerText = "✅ 已匯出備份檔";
}

function importData(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const data = JSON.parse(reader.result);
            if (!data || data.app !== "pingtan-ledger" || !Array.isArray(data.transactions)) {
                throw new Error("format");
            }
            if (!confirm(`備份檔含 ${data.transactions.length} 筆紀錄，匯入將覆蓋目前資料，確定嗎？`)) {
                input.value = "";
                return;
            }
            transactions = data.transactions;
            saveTransactions();
            if (data.settings) {
                localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(data.settings));
                loadState();
                syncUnitButtons();
            }
            updateSystem();
            document.getElementById("backup-msg").innerText = "✅ 匯入完成";
            showToast("匯入完成 ✅");
        } catch (e) {
            document.getElementById("backup-msg").innerText = "❌ 檔案格式錯誤，匯入失敗";
        }
        input.value = "";
    };
    reader.readAsText(file);
}

function clearAllData() {
    if (!confirm("確定要清除全部資料嗎？此動作無法復原！")) return;
    if (!confirm("再次確認：所有帳目與設定將永久刪除。")) return;
    localStorage.removeItem(STORAGE_TX);
    localStorage.removeItem(STORAGE_SETTINGS);
    location.reload();
}

// ===== 表單提交 =====
document.getElementById("tx-form").addEventListener("submit", function (e) {
    e.preventDefault();

    const dateInput = document.getElementById("form-date").value;
    const date = dateInput || getTodayStr();
    const type = document.getElementById("form-type").value;
    const splitCheckbox = document.getElementById("form-split");
    const isSplit = type === "代墊" && splitCheckbox && splitCheckbox.checked;
    
    const mainCat = document.getElementById("form-main-cat").value;
    const subCat = document.getElementById("form-sub-cat").value;
    const amountRaw = document.getElementById("form-amount").value;
    const amount = parseInt(amountRaw, 10);
    const memo = document.getElementById("form-memo").value;

    if (!amountRaw || isNaN(amount) || amount <= 0) {
        showToast("請輸入有效的金額（需大於 0）");
        return;
    }

    if (isSplit) {
        const ownAmt = parseInt(document.getElementById("form-split-own").value, 10) || 0;
        const reimburseAmt = Math.max(0, amount - ownAmt);
        
        if (ownAmt <= 0 && reimburseAmt <= 0) {
            showToast("金額分配有誤");
            return;
        }

        const rawCode = document.getElementById("form-code").value.trim();
        const code = rawCode || ("代墊-" + Date.now().toString().slice(-4));
        const timestamp = Date.now();
        
        // 自己花費（支出）
        if (ownAmt > 0) {
            transactions.push({
                id: timestamp,
                date: date,
                type: "支出",
                mainCat: mainCat,
                subCat: subCat === "-" ? "" : subCat,
                amount: ownAmt,
                memo: memo + (memo ? " " : "") + "(代墊拆帳-自付)",
                reimbursed: false
            });
        }
        
        // 別人還款（代墊）
        if (reimburseAmt > 0) {
            transactions.push({
                id: timestamp + 1,
                date: date,
                type: "代墊",
                mainCat: "代墊帳款",
                subCat: "代墊墊款",
                amount: reimburseAmt,
                memo: memo,
                code: code,
                reimbursed: false
            });
        }
    } else {
        let code;
        if (type === "代墊") {
            const rawCode = document.getElementById("form-code").value.trim();
            code = rawCode || ("代墊-" + Date.now().toString().slice(-4));
        }

        transactions.push({
            id: Date.now(),
            date: date,
            type: type,
            mainCat: mainCat,
            subCat: subCat === "-" ? "" : subCat,
            amount: amount,
            memo: memo,
            code: code,
            reimbursed: false
        });
    }

    saveTransactions();

    // 切換檢視到該筆紀錄所在月份
    selectedMonth = date.slice(0, 7);
    selectedDay = null;
    updateSystem();

    document.getElementById("form-amount").value = "";
    if (document.getElementById("form-split-own")) document.getElementById("form-split-own").value = "";
    document.getElementById("form-memo").value = "";
    document.getElementById("form-code").value = "";
    if (splitCheckbox) splitCheckbox.checked = false;
    updateCategories();

    showToast("已儲存 ✅");
    showPage(type === "代墊" ? "reimburse" : "detail");
});

// ===== 初始化 =====
function initBudgetSettings() {
    const container = document.getElementById("budget-settings-container");
    if (!container) return;
    container.innerHTML = "";
    Object.keys(categories["支出"]).forEach(mainCat => {
        categories["支出"][mainCat].forEach(subCat => {
            const key = "budget_" + subCat;
            const id = "cfg-budget-" + subCat;
            SETTING_FIELDS.push({ key, id });
            container.innerHTML += `
                <label>${subCat} (年度預算)
                    <input type="number" id="${id}" value="0" inputmode="numeric" oninput="onSettingChanged()">
                </label>
            `;
        });
    });
}

function updateBudgetInfo() {
    const type = document.getElementById("form-type").value;
    const info = document.getElementById("budget-info");
    const subCat = document.getElementById("form-sub-cat").value;
    const dateInput = document.getElementById("form-date");
    const date = (dateInput ? dateInput.value : "") || getTodayStr();
    
    if (type !== "支出" || subCat === "-" || !subCat || !info) {
        if (info) info.style.display = "none";
        return;
    }
    
    const budgetInput = document.getElementById("cfg-budget-" + subCat);
    if (!budgetInput) {
        info.style.display = "none";
        return;
    }
    const budget = parseInt(budgetInput.value, 10) || 0;
    if (budget <= 0) {
        info.style.display = "none";
        return;
    }
    
    const year = date.slice(0, 4);
    const spentThisYear = transactions
        .filter(t => t.type === "支出" && t.subCat === subCat && t.date && t.date.slice(0, 4) === year)
        .reduce((sum, t) => sum + t.amount, 0);
        
    const remaining = budget - spentThisYear;
    info.innerText = `今年 ${subCat} 已花費 $${spentThisYear.toLocaleString()}，剩餘額度 $${remaining.toLocaleString()}`;
    info.style.display = "block";
    info.style.color = remaining < 0 ? "var(--red)" : "var(--primary)";
}

initBudgetSettings();
loadState();
document.getElementById("form-date").value = getTodayStr();
document.getElementById("month-picker").value = selectedMonth;
updateCategories();
syncUnitButtons();
updateSystem();

// 第一次使用（尚無任何設定）時引導到設定頁；支援 #detail 等 hash 直接開啟指定分頁
const hashPage = location.hash.slice(1);
if (["overview", "detail", "add", "reimburse", "settings"].includes(hashPage)) {
    showPage(hashPage);
} else if (!localStorage.getItem(STORAGE_SETTINGS)) {
    showPage("settings");
    showToast("首次使用，請先設定財務參數 ⚙️");
}

// ===== 註冊 Service Worker（離線支援） =====
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("sw.js").catch(() => { /* 離線功能不可用時仍可正常記帳 */ });
    });
}
