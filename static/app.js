// Global chart state objects so charts update smoothly without destroying roots
let barChartState = null;
let lineChartState = null;
let donutChartState = null;
let stackedChartState = null;

// Apple-inspired dynamic color palette cycled automatically for any number of products
const APPLE_PALETTE = [
    0x0071e3, // Apple Blue
    0x34c759, // Apple Green
    0xff9500, // Apple Orange
    0xaf52de, // Apple Purple
    0xff2d55, // Apple Pink
    0x5ac8fa  // Apple Teal
];

const kpiCurrentValues = { revenue: 0, profit: 0, margin: 0, units: 0 };

/** Read currently selected radio value for a given radio group name */
function getRadioValue(name) {
    const checked = document.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : "ALL";
}

/** Display or clear API error notifications cleanly */
function setErrorState(message) {
    const banner = document.getElementById("errorBanner");
    if (!banner) return;
    if (message) {
        banner.textContent = message;
        banner.hidden = false;
    } else {
        banner.textContent = "";
        banner.hidden = true;
    }
}

/** Smooth easeOutQuart numeric tweening for executive KPI cards */
function animateValue(elementId, key, endValue, formatter, duration = 420) {
    const el = document.getElementById(elementId);
    if (!el) return;

    const startValue = kpiCurrentValues[key] || 0;
    const startTime = performance.now();

    function step(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 4);
        const current = startValue + (endValue - startValue) * eased;

        el.textContent = formatter(current);

        if (progress < 1) {
            requestAnimationFrame(step);
        } else {
            kpiCurrentValues[key] = endValue;
            el.textContent = formatter(endValue);
        }
    }

    requestAnimationFrame(step);
}

/** Update top 4 KPI cards from filtered records */
function updateKPIs(data) {
    const totalRevenue = data.reduce((sum, item) => sum + item.revenue, 0);
    const totalProfit = data.reduce((sum, item) => sum + item.net_profit, 0);
    const totalUnits = data.reduce((sum, item) => sum + item.units_sold, 0);
    const margin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

    animateValue("kpiRevenue", "revenue", totalRevenue, v => `$${Math.round(v).toLocaleString()}`);
    animateValue("kpiProfit", "profit", totalProfit, v => `$${Math.round(v).toLocaleString()}`);
    animateValue("kpiMargin", "margin", margin, v => `${v.toFixed(1)}%`);
    animateValue("kpiUnits", "units", totalUnits, v => `${Math.round(v).toLocaleString()}`);
}

/** Helper to attach clean axis titles to XYChart X and Y axes */
function addAxisTitles(root, xAxis, yAxis, xTitleText, yTitleText) {
    const xLabel = am5.Label.new(root, {
        text: xTitleText,
        x: am5.p50,
        centerX: am5.p50,
        paddingTop: 8,
        fontSize: 12,
        fontWeight: "600",
        fill: am5.color(0x6e6e73)
    });
    xAxis.children.push(xLabel);

    const yLabel = am5.Label.new(root, {
        text: yTitleText,
        rotation: -90,
        y: am5.p50,
        centerX: am5.p50,
        paddingBottom: 8,
        fontSize: 12,
        fontWeight: "600",
        fill: am5.color(0x6e6e73)
    });
    yAxis.children.unshift(yLabel);

    return { xLabel, yLabel };
}

/** CHART 1: Aggregated Grouped Column Chart (dynamically drills into Products when a single Hub is chosen) */
function initBarChart() {
    const root = am5.Root.new("barChartDiv");
    root.setThemes([am5themes_Animated.new(root)]);

    const chart = root.container.children.push(
        am5xy.XYChart.new(root, {
            paddingLeft: 12,
            paddingRight: 16,
            layout: root.verticalLayout
        })
    );

    const cursor = chart.set("cursor", am5xy.XYCursor.new(root, { behavior: "none" }));
    cursor.lineY.set("visible", false);

    const xRenderer = am5xy.AxisRendererX.new(root, { minGridDistance: 20 });
    xRenderer.labels.template.setAll({ fontSize: 12, fill: am5.color(0x1d1d1f), fontWeight: "500" });
    xRenderer.grid.template.setAll({ strokeOpacity: 0.06 });

    const yRenderer = am5xy.AxisRendererY.new(root, {});
    yRenderer.labels.template.setAll({ fontSize: 11, fill: am5.color(0x6e6e73) });
    yRenderer.grid.template.setAll({ strokeOpacity: 0.08 });

    const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, { categoryField: "label", renderer: xRenderer })
    );
    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, { renderer: yRenderer, min: 0 })
    );
    const axisLabels = addAxisTitles(root, xAxis, yAxis, "Regional Retail Hub", "Amount (USD)");

    const revSeries = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "Gross Revenue",
            xAxis,
            yAxis,
            valueYField: "revenue",
            categoryXField: "label",
            fill: am5.color(APPLE_PALETTE[0]),
            stroke: am5.color(APPLE_PALETTE[0]),
            interpolationDuration: 450,
            interpolationEasing: am5.ease.out(am5.ease.cubic),
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryX} — {name}: ${valueY.formatNumber('#,###')}"
            })
        })
    );
    revSeries.columns.template.setAll({ cornerRadiusTL: 6, cornerRadiusTR: 6, strokeOpacity: 0 });

    const profSeries = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "Net Profit",
            xAxis,
            yAxis,
            valueYField: "net_profit",
            categoryXField: "label",
            fill: am5.color(APPLE_PALETTE[1]),
            stroke: am5.color(APPLE_PALETTE[1]),
            interpolationDuration: 450,
            interpolationEasing: am5.ease.out(am5.ease.cubic),
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryX} — {name}: ${valueY.formatNumber('#,###')}"
            })
        })
    );
    profSeries.columns.template.setAll({ cornerRadiusTL: 6, cornerRadiusTR: 6, strokeOpacity: 0 });

    const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
    legend.labels.template.setAll({ fontSize: 12, fill: am5.color(0x1d1d1f) });
    legend.data.setAll(chart.series.values);

    return { root, xAxis, revSeries, profSeries, axisLabels };
}

function updateBarChart(data) {
    const isFirstLoad = !barChartState;
    if (isFirstLoad) barChartState = initBarChart();

    const selectedBranch = getRadioValue("branch");
    const groupByProduct = selectedBranch !== "ALL";

    const titleEl = document.getElementById("barChartTitle");
    if (titleEl) {
        titleEl.textContent = groupByProduct
            ? `Gross Revenue vs. Net Profit in ${selectedBranch} (by Product Line)`
            : "Gross Revenue vs. Net Profit by Regional Hub";
    }
    barChartState.axisLabels.xLabel.set(
        "text",
        groupByProduct ? `Product Line (${selectedBranch})` : "Regional Retail Hub"
    );

    const grouped = {};
    data.forEach(item => {
        const key = groupByProduct ? item.product : item.branch;
        if (!grouped[key]) {
            grouped[key] = { label: key, revenue: 0, net_profit: 0 };
        }
        grouped[key].revenue += item.revenue;
        grouped[key].net_profit += item.net_profit;
    });

    const chartData = Object.values(grouped);
    barChartState.xAxis.data.setAll(chartData);
    barChartState.revSeries.data.setAll(chartData);
    barChartState.profSeries.data.setAll(chartData);

    if (isFirstLoad) {
        barChartState.revSeries.appear(500);
        barChartState.profSeries.appear(500);
    }
}

/** Toggle Revenue / Profit series visibility from top checkboxes */
function toggleBarSeries() {
    if (!barChartState) return;
    const showRev = document.getElementById("chkRevenue").checked;
    const showProf = document.getElementById("chkProfit").checked;
    showRev ? barChartState.revSeries.show() : barChartState.revSeries.hide();
    showProf ? barChartState.profSeries.show() : barChartState.profSeries.hide();
}

/** CHART 2: Monthly Net Profit Line Chart (Sorted by numeric month_num from SQLite) */
function initLineChart() {
    const root = am5.Root.new("lineChartDiv");
    root.setThemes([am5themes_Animated.new(root)]);

    const chart = root.container.children.push(
        am5xy.XYChart.new(root, {
            paddingLeft: 12,
            paddingRight: 20,
            layout: root.verticalLayout
        })
    );

    chart.set("cursor", am5xy.XYCursor.new(root, { behavior: "none" }));

    const xRenderer = am5xy.AxisRendererX.new(root, { minGridDistance: 25 });
    xRenderer.labels.template.setAll({ fontSize: 12, fill: am5.color(0x6e6e73) });
    xRenderer.grid.template.setAll({ strokeOpacity: 0.06 });

    const yRenderer = am5xy.AxisRendererY.new(root, {});
    yRenderer.labels.template.setAll({ fontSize: 11, fill: am5.color(0x6e6e73) });
    yRenderer.grid.template.setAll({ strokeOpacity: 0.08 });

    const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, { categoryField: "month_name", renderer: xRenderer })
    );
    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, { renderer: yRenderer })
    );
    addAxisTitles(root, xAxis, yAxis, "Reporting Month (FY 2026)", "Net Profit (USD)");

    const series = chart.series.push(
        am5xy.LineSeries.new(root, {
            name: "Net Profit",
            xAxis,
            yAxis,
            valueYField: "net_profit",
            categoryXField: "month_name",
            stroke: am5.color(APPLE_PALETTE[0]),
            fill: am5.color(APPLE_PALETTE[0]),
            interpolationDuration: 450,
            interpolationEasing: am5.ease.out(am5.ease.cubic),
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryX} Net Profit: ${valueY.formatNumber('#,###')}"
            })
        })
    );

    series.strokes.template.setAll({ strokeWidth: 3 });
    series.bullets.push(() =>
        am5.Bullet.new(root, {
            sprite: am5.Circle.new(root, {
                radius: 5,
                fill: am5.color(APPLE_PALETTE[0]),
                stroke: am5.color(0xffffff),
                strokeWidth: 2
            })
        })
    );

    return { root, xAxis, series };
}

function updateLineChart(data) {
    const isFirstLoad = !lineChartState;
    if (isFirstLoad) lineChartState = initLineChart();

    const byMonth = {};
    data.forEach(item => {
        if (!byMonth[item.month_num]) {
            byMonth[item.month_num] = {
                month_num: item.month_num,
                month_name: item.month_name,
                net_profit: 0
            };
        }
        byMonth[item.month_num].net_profit += item.net_profit;
    });

    const lineData = Object.values(byMonth).sort((a, b) => a.month_num - b.month_num);
    lineChartState.xAxis.data.setAll(lineData);
    lineChartState.series.data.setAll(lineData);

    if (isFirstLoad) lineChartState.series.appear(500);
}

/** CHART 3: Always-Visible Donut Chart (Data-driven product slices & dynamic Apple color palette) */
function initDonutChart() {
    const root = am5.Root.new("donutChartDiv");
    root.setThemes([am5themes_Animated.new(root)]);

    const chart = root.container.children.push(
        am5percent.PieChart.new(root, {
            innerRadius: am5.percent(56),
            layout: root.verticalLayout
        })
    );

    const series = chart.series.push(
        am5percent.PieSeries.new(root, {
            valueField: "revenue",
            categoryField: "product",
            alignLabels: false
        })
    );

    // Dynamic palette generated from APPLE_PALETTE for any number of products
    series.get("colors").set(
        "colors",
        APPLE_PALETTE.map(hex => am5.color(hex))
    );

    series.slices.template.setAll({
        cornerRadius: 6,
        stroke: am5.color(0xffffff),
        strokeWidth: 2,
        tooltipText: "{category}: ${value.formatNumber('#,###')} ({valuePercentTotal.formatNumber('0.0')}%)"
    });

    series.labels.template.setAll({
        text: "{category}\n{valuePercentTotal.formatNumber('0.0')}%",
        fontSize: 12,
        fill: am5.color(0x1d1d1f)
    });

    const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
    legend.labels.template.setAll({ fontSize: 12, fill: am5.color(0x1d1d1f) });
    legend.data.setAll(series.dataItems);

    return { root, series, legend };
}

function updateDonutChart(allProductData) {
    const isFirstLoad = !donutChartState;
    if (isFirstLoad) donutChartState = initDonutChart();

    const byProduct = {};
    allProductData.forEach(item => {
        if (!byProduct[item.product]) {
            byProduct[item.product] = { product: item.product, revenue: 0 };
        }
        byProduct[item.product].revenue += item.revenue;
    });

    const donutData = Object.values(byProduct);
    donutChartState.series.data.setAll(donutData);
    donutChartState.legend.data.setAll(donutChartState.series.dataItems);

    if (isFirstLoad) donutChartState.series.appear(500, 80);
}

/** CHART 4: Stacked Column Chart (Series generated dynamically from products in data) */
function initStackedChart() {
    const root = am5.Root.new("stackedChartDiv");
    root.setThemes([am5themes_Animated.new(root)]);

    const chart = root.container.children.push(
        am5xy.XYChart.new(root, {
            paddingLeft: 12,
            paddingRight: 16,
            layout: root.verticalLayout
        })
    );

    const xRenderer = am5xy.AxisRendererX.new(root, { minGridDistance: 20 });
    xRenderer.labels.template.setAll({ fontSize: 12, fill: am5.color(0x1d1d1f), fontWeight: "500" });
    xRenderer.grid.template.setAll({ strokeOpacity: 0.06 });

    const yRenderer = am5xy.AxisRendererY.new(root, {});
    yRenderer.labels.template.setAll({ fontSize: 11, fill: am5.color(0x6e6e73) });
    yRenderer.grid.template.setAll({ strokeOpacity: 0.08 });

    const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, { categoryField: "branch", renderer: xRenderer })
    );
    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, { renderer: yRenderer, min: 0 })
    );
    addAxisTitles(root, xAxis, yAxis, "Regional Retail Hub", "Hardware Units Sold");

    const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
    legend.labels.template.setAll({ fontSize: 12, fill: am5.color(0x1d1d1f) });

    return { root, chart, xAxis, yAxis, legend, seriesMap: {} };
}

function updateStackedChart(data) {
    const isFirstLoad = !stackedChartState;
    if (isFirstLoad) stackedChartState = initStackedChart();

    const { root, chart, xAxis, yAxis, legend, seriesMap } = stackedChartState;

    // Discover unique product names dynamically from incoming API records
    const products = [...new Set(data.map(item => item.product))];

    // Create series dynamically for any product not yet registered
    products.forEach(productName => {
        if (!seriesMap[productName]) {
            const colorHex = APPLE_PALETTE[Object.keys(seriesMap).length % APPLE_PALETTE.length];
            const series = chart.series.push(
                am5xy.ColumnSeries.new(root, {
                    name: productName,
                    stacked: true,
                    xAxis,
                    yAxis,
                    valueYField: productName,
                    categoryXField: "branch",
                    fill: am5.color(colorHex),
                    stroke: am5.color(colorHex),
                    interpolationDuration: 450,
                    interpolationEasing: am5.ease.out(am5.ease.cubic),
                    tooltip: am5.Tooltip.new(root, {
                        labelText: "{categoryX} — {name}: {valueY.formatNumber('#,###')} units"
                    })
                })
            );
            series.columns.template.setAll({ strokeOpacity: 0 });
            seriesMap[productName] = series;
            legend.data.setAll(chart.series.values);
        }
    });

    // Build rows with 0 defaults for all known products so stacked bars animate cleanly
    const byBranch = {};
    data.forEach(item => {
        if (!byBranch[item.branch]) {
            byBranch[item.branch] = { branch: item.branch };
            Object.keys(seriesMap).forEach(p => {
                byBranch[item.branch][p] = 0;
            });
        }
        byBranch[item.branch][item.product] += item.units_sold;
    });

    const stackedData = Object.values(byBranch);
    xAxis.data.setAll(stackedData);

    Object.entries(seriesMap).forEach(([productName, series]) => {
        series.data.setAll(stackedData);
        if (products.includes(productName)) {
            series.show();
        } else {
            series.hide();
        }
        if (isFirstLoad) series.appear(500);
    });
}

/** Show or hide Chart 4 based on checkbox state */
function toggleUnitMixCard() {
    const card = document.getElementById("unitMixCard");
    const checked = document.getElementById("chkUnitChart").checked;
    if (card) card.style.display = checked ? "block" : "none";
}

/** Slide the active pill indicator inside each segmented radio group */
function updateSegmentedGliders() {
    document.querySelectorAll(".segmented-control").forEach(group => {
        let glider = group.querySelector(".seg-glider");
        if (!glider) {
            glider = document.createElement("div");
            glider.className = "seg-glider";
            group.prepend(glider);
        }

        const activeInput = group.querySelector('input[type="radio"]:checked');
        const activeLabel = activeInput ? activeInput.closest(".seg-item") : null;
        if (activeLabel) {
            glider.style.width = `${activeLabel.offsetWidth}px`;
            glider.style.transform = `translateX(${activeLabel.offsetLeft - 4}px)`;
        }
    });
}

/** Fetch filtered data and refresh all KPIs and charts with graceful error handling */
function loadDashboard() {
    updateSegmentedGliders();
    setErrorState(null);

    const boxes = document.querySelectorAll(".chart-box");
    boxes.forEach(b => (b.style.opacity = "0.35"));

    const branch = encodeURIComponent(getRadioValue("branch"));
    const product = encodeURIComponent(getRadioValue("product"));
    const period = encodeURIComponent(getRadioValue("period"));

    Promise.all([
        fetch(`/api/sales?branch=${branch}&product=${product}&period=${period}`).then(r => {
            if (!r.ok) throw new Error(`Server returned HTTP ${r.status}`);
            return r.json();
        }),
        fetch(`/api/sales?branch=${branch}&product=ALL&period=${period}`).then(r => {
            if (!r.ok) throw new Error(`Server returned HTTP ${r.status}`);
            return r.json();
        })
    ])
        .then(([filteredData, hubAllProductsData]) => {
            updateKPIs(filteredData);
            updateBarChart(filteredData);
            updateLineChart(filteredData);
            updateDonutChart(hubAllProductsData);
            updateStackedChart(filteredData);
            toggleBarSeries();
        })
        .catch(err => {
            setErrorState(`Unable to load sales data from Flask API (${err.message}). Verify app.py is running.`);
        })
        .finally(() => {
            setTimeout(() => {
                boxes.forEach(b => (b.style.opacity = "1"));
            }, 90);
        });
}

/** Switch top navigation views (Dashboard, Database Tables, Source Code) */
function switchView(viewId, btn) {
    document.querySelectorAll(".view-section").forEach(sec => sec.classList.remove("active"));
    document.querySelectorAll(".nav-tab").forEach(tab => tab.classList.remove("active"));

    const target = document.getElementById(viewId);
    if (target) target.classList.add("active");
    if (btn) btn.classList.add("active");

    if (viewId === "tablesView") loadDatabaseTables();
    if (viewId === "sourceView") loadSourceCode();
    if (viewId === "dashboardView") updateSegmentedGliders();
}

/** Render HTML tables for normalized SQLite schema inspection */
function renderHtmlTable(rows, columns) {
    if (!rows || rows.length === 0) return "<p>No records found.</p>";
    const headers = columns.map(c => `<th>${c}</th>`).join("");
    const body = rows
        .map(row => `<tr>${columns.map(c => `<td>${row[c]}</td>`).join("")}</tr>`)
        .join("");
    return `<table class="data-table"><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table>`;
}

function loadDatabaseTables() {
    fetch("/api/tables")
        .then(r => r.json())
        .then(data => {
            document.getElementById("branchesTableWrap").innerHTML = renderHtmlTable(
                data.branches,
                ["branch_id", "branch_name", "country", "region", "employees"]
            );
            document.getElementById("productsTableWrap").innerHTML = renderHtmlTable(
                data.products,
                ["product_id", "product_name", "category", "unit_price", "unit_cost"]
            );

            const totalSales = data.sales.length;
            const shownRows = data.sales.slice(0, 24);
            const salesTitle = document.getElementById("salesTableTitle");
            if (salesTitle) {
                salesTitle.innerHTML = `Table 3: <code>sales</code> (Showing First ${shownRows.length} of ${totalSales} Normalized Records)`;
            }

            document.getElementById("salesTableWrap").innerHTML = renderHtmlTable(
                shownRows,
                ["sale_id", "branch_name", "product_name", "year", "month_num", "month_name", "units_sold", "revenue", "net_profit"]
            );
        });
}

/** Load and display commented source files inside the dashboard */
function loadSourceCode() {
    const container = document.getElementById("sourceFilesContainer");
    if (container.dataset.loaded === "true") return;

    fetch("/api/source")
        .then(r => r.json())
        .then(files => {
            container.innerHTML = "";
            Object.entries(files).forEach(([filename, content]) => {
                const block = document.createElement("div");
                block.className = "source-card";
                const pre = document.createElement("pre");
                pre.textContent = content;
                block.innerHTML = `<div class="source-header"><strong>${filename}</strong></div>`;
                block.appendChild(pre);
                container.appendChild(block);
            });
            container.dataset.loaded = "true";
        });
}

window.addEventListener("resize", updateSegmentedGliders);
window.addEventListener("DOMContentLoaded", () => {
    updateSegmentedGliders();
    loadDashboard();
});