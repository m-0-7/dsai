// Persistent chart state references for smooth in-place data updates
let barChartState = null;
let lineChartState = null;
let donutChartState = null;
let stackedChartState = null;
let empChartState = null;
let marginChartState = null;
let halfYearChartState = null;

// Deterministic color mapping tied strictly to product and hub names
const PRODUCT_COLORS = {
    iPhone: 0x0071e3,  // Apple Blue
    MacBook: 0x34c759, // Apple Green
    iPad: 0xff9500     // Apple Orange
};

const HUB_COLORS = {
    Cupertino: 0x0071e3, // Apple Blue
    London: 0x34c759,    // Apple Green
    Tokyo: 0xff9500,     // Apple Orange
    Dubai: 0xaf52de      // Apple Purple
};

const FALLBACK_PALETTE = [0x0071e3, 0x34c759, 0xff9500, 0xaf52de, 0xff2d55, 0x5ac8fa];
const kpiCurrentValues = { revenue: 0, profit: 0, margin: 0, units: 0 };

/** Resolve consistent hex color for a given product name */
function getProductColor(productName, index = 0) {
    return PRODUCT_COLORS[productName] ?? FALLBACK_PALETTE[index % FALLBACK_PALETTE.length];
}

/** Resolve consistent hex color for a given regional hub */
function getHubColor(hubName, index = 0) {
    return HUB_COLORS[hubName] ?? FALLBACK_PALETTE[index % FALLBACK_PALETTE.length];
}

/** Read currently checked radio button value for a radio group */
function getRadioValue(name) {
    const checked = document.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : "ALL";
}

/** Show or hide API error and empty-dataset banners */
function setStatusBanners({ errorMessage = null, isEmpty = false }) {
    const errorBanner = document.getElementById("errorBanner");
    const emptyBanner = document.getElementById("emptyBanner");

    if (errorBanner) {
        errorBanner.textContent = errorMessage || "";
        errorBanner.hidden = !errorMessage;
    }
    if (emptyBanner) {
        emptyBanner.hidden = !isEmpty || Boolean(errorMessage);
    }
}

/** Show or hide subtle loading indicator during API fetches */
function setLoadingState(isLoading) {
    const pill = document.getElementById("loadingPill");
    if (pill) pill.hidden = !isLoading;

    document.querySelectorAll(".chart-box").forEach(box => {
        box.style.opacity = isLoading ? "0.4" : "1";
    });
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

/** Attach clean X and Y axis titles to an XYChart */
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

/** Configure compact currency abbreviation ($1.2M, $450K) on a root's number formatter */
function applyCurrencyAbbreviation(root) {
    root.numberFormatter.set("numberFormat", "#.0a");
    root.numberFormatter.set("bigNumberPrefixes", [
        { number: 1e3, suffix: "K" },
        { number: 1e6, suffix: "M" },
        { number: 1e9, suffix: "B" }
    ]);
}

/** ======================================================================== */
/** CHART 1: Sorted Grouped Column Chart (Abbreviated USD Axis)              */
/** ======================================================================== */
function initBarChart() {
    const root = am5.Root.new("barChartDiv");
    root.setThemes([am5themes_Animated.new(root)]);
    applyCurrencyAbbreviation(root);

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
        am5xy.ValueAxis.new(root, {
            renderer: yRenderer,
            min: 0,
            numberFormat: "$#.0a"
        })
    );
    const axisLabels = addAxisTitles(root, xAxis, yAxis, "Regional Retail Hub", "Amount (USD)");

    const revSeries = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "Gross Revenue",
            xAxis,
            yAxis,
            valueYField: "revenue",
            categoryXField: "label",
            fill: am5.color(0x0071e3),
            stroke: am5.color(0x0071e3),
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
            fill: am5.color(0x34c759),
            stroke: am5.color(0x34c759),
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
            ? `Gross Revenue vs. Net Profit in ${selectedBranch} (by Product)`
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

    // Sort bars descending by Gross Revenue
    const chartData = Object.values(grouped).sort((a, b) => b.revenue - a.revenue);
    barChartState.xAxis.data.setAll(chartData);
    barChartState.revSeries.data.setAll(chartData);
    barChartState.profSeries.data.setAll(chartData);

    if (isFirstLoad) {
        barChartState.revSeries.appear(500);
        barChartState.profSeries.appear(500);
    }
}

function toggleBarSeries() {
    if (!barChartState) return;
    const showRev = document.getElementById("chkRevenue").checked;
    const showProf = document.getElementById("chkProfit").checked;
    showRev ? barChartState.revSeries.show() : barChartState.revSeries.hide();
    showProf ? barChartState.profSeries.show() : barChartState.profSeries.hide();
}

/** ======================================================================== */
/** CHART 2: Multi-Line Net Profit Trajectory (One Line per Hub)             */
/** ======================================================================== */
function initLineChart() {
    const root = am5.Root.new("lineChartDiv");
    root.setThemes([am5themes_Animated.new(root)]);
    applyCurrencyAbbreviation(root);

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
        am5xy.ValueAxis.new(root, {
            renderer: yRenderer,
            numberFormat: "$#.0a"
        })
    );
    addAxisTitles(root, xAxis, yAxis, "Reporting Month (FY 2026)", "Net Profit (USD)");

    const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
    legend.labels.template.setAll({ fontSize: 12, fill: am5.color(0x1d1d1f) });

    return { root, chart, xAxis, yAxis, legend, seriesMap: {} };
}

function updateLineChart(data) {
    const isFirstLoad = !lineChartState;
    if (isFirstLoad) lineChartState = initLineChart();

    const { root, chart, xAxis, yAxis, legend, seriesMap } = lineChartState;
    const hubs = [...new Set(data.map(d => d.branch))];

    // Ensure a dedicated LineSeries exists for each hub
    hubs.forEach((hubName, idx) => {
        if (!seriesMap[hubName]) {
            const hex = getHubColor(hubName, idx);
            const series = chart.series.push(
                am5xy.LineSeries.new(root, {
                    name: hubName,
                    xAxis,
                    yAxis,
                    valueYField: hubName,
                    categoryXField: "month_name",
                    stroke: am5.color(hex),
                    fill: am5.color(hex),
                    interpolationDuration: 450,
                    interpolationEasing: am5.ease.out(am5.ease.cubic),
                    tooltip: am5.Tooltip.new(root, {
                        labelText: "{name} ({categoryX}): ${valueY.formatNumber('#,###')}"
                    })
                })
            );
            series.strokes.template.setAll({ strokeWidth: 2.6 });
            series.bullets.push(() =>
                am5.Bullet.new(root, {
                    sprite: am5.Circle.new(root, {
                        radius: 4.5,
                        fill: am5.color(hex),
                        stroke: am5.color(0xffffff),
                        strokeWidth: 1.5
                    })
                })
            );
            seriesMap[hubName] = series;
            legend.data.setAll(chart.series.values);
        }
    });

    // Pivot monthly records into { month_num, month_name, Cupertino, London, Tokyo, Dubai }
    const byMonth = {};
    data.forEach(item => {
        if (!byMonth[item.month_num]) {
            byMonth[item.month_num] = {
                month_num: item.month_num,
                month_name: item.month_name
            };
        }
        byMonth[item.month_num][item.branch] =
            (byMonth[item.month_num][item.branch] || 0) + item.net_profit;
    });

    const lineData = Object.values(byMonth).sort((a, b) => a.month_num - b.month_num);
    xAxis.data.setAll(lineData);

    Object.entries(seriesMap).forEach(([hubName, series]) => {
        if (hubs.includes(hubName)) {
            series.data.setAll(lineData);
            series.show();
            if (isFirstLoad) series.appear(500);
        } else {
            series.hide();
        }
    });
}

/** ======================================================================== */
/** CHART 3: Always-Visible Product Share Donut Chart (Consistent Colors)    */
/** ======================================================================== */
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
            fillField: "sliceColor",
            alignLabels: false
        })
    );

    series.slices.template.setAll({
        cornerRadius: 6,
        stroke: am5.color(0xffffff),
        strokeWidth: 2,
        templateField: "sliceSettings",
        tooltipText: "{category}: ${value.formatNumber('#,###')} ({valuePercentTotal.formatNumber('0.0')}%)"
    });

    series.labels.template.setAll({
        text: "{category}\n{valuePercentTotal.formatNumber('0.0')}%",
        fontSize: 12,
        fill: am5.color(0x1d1d1f)
    });

    const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
    legend.labels.template.setAll({ fontSize: 12, fill: am5.color(0x1d1d1f) });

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

    const donutData = Object.values(byProduct).map((row, idx) => {
        const color = am5.color(getProductColor(row.product, idx));
        return {
            ...row,
            sliceSettings: { fill: color, stroke: am5.color(0xffffff) }
        };
    });

    donutChartState.series.data.setAll(donutData);
    donutChartState.legend.data.setAll(donutChartState.series.dataItems);

    if (isFirstLoad) donutChartState.series.appear(500, 80);
}

/** ======================================================================== */
/** CHART 4: Stacked Column Chart (Consistent Product Colors)                */
/** ======================================================================== */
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
    const products = [...new Set(data.map(item => item.product))];

    products.forEach((productName, idx) => {
        if (!seriesMap[productName]) {
            const colorHex = getProductColor(productName, idx);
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
        products.includes(productName) ? series.show() : series.hide();
        if (isFirstLoad) series.appear(500);
    });
}

function toggleUnitMixCard() {
    const card = document.getElementById("unitMixCard");
    const checked = document.getElementById("chkUnitChart").checked;
    if (card) card.style.display = checked ? "block" : "none";
}

/** ======================================================================== */
/** CHART 5: Revenue per Employee by Hub (Total Hub Revenue / Staff Count)   */
/** ======================================================================== */
function initEmployeeChart() {
    const root = am5.Root.new("empChartDiv");
    root.setThemes([am5themes_Animated.new(root)]);
    applyCurrencyAbbreviation(root);

    const chart = root.container.children.push(
        am5xy.XYChart.new(root, { paddingLeft: 12, paddingRight: 16, layout: root.verticalLayout })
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
        am5xy.ValueAxis.new(root, { renderer: yRenderer, min: 0, numberFormat: "$#.0a" })
    );
    addAxisTitles(root, xAxis, yAxis, "Regional Retail Hub", "Revenue / Employee (USD)");

    const series = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "Revenue per Employee",
            xAxis,
            yAxis,
            valueYField: "rev_per_emp",
            categoryXField: "branch",
            fill: am5.color(0xaf52de),
            stroke: am5.color(0xaf52de),
            interpolationDuration: 450,
            interpolationEasing: am5.ease.out(am5.ease.cubic),
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryX} ({employees} staff): ${valueY.formatNumber('#,###')} / employee"
            })
        })
    );
    series.columns.template.setAll({ cornerRadiusTL: 6, cornerRadiusTR: 6, strokeOpacity: 0, width: am5.percent(55) });

    return { root, xAxis, series };
}

function updateEmployeeChart(allProductHubData) {
    const isFirstLoad = !empChartState;
    if (isFirstLoad) empChartState = initEmployeeChart();

    const byHub = {};
    allProductHubData.forEach(item => {
        if (!byHub[item.branch]) {
            byHub[item.branch] = { branch: item.branch, revenue: 0, employees: item.employees };
        }
        byHub[item.branch].revenue += item.revenue;
    });

    const empData = Object.values(byHub)
        .map(row => ({
            ...row,
            rev_per_emp: row.employees > 0 ? Math.round(row.revenue / row.employees) : 0
        }))
        .sort((a, b) => b.rev_per_emp - a.rev_per_emp);

    empChartState.xAxis.data.setAll(empData);
    empChartState.series.data.setAll(empData);
    if (isFirstLoad) empChartState.series.appear(500);
}

/** ======================================================================== */
/** CHART 6: Profit Margin by Product (Uses unit_price & unit_cost)          */
/** ======================================================================== */
function initMarginChart() {
    const root = am5.Root.new("marginChartDiv");
    root.setThemes([am5themes_Animated.new(root)]);

    const chart = root.container.children.push(
        am5xy.XYChart.new(root, { paddingLeft: 12, paddingRight: 16, layout: root.verticalLayout })
    );

    const xRenderer = am5xy.AxisRendererX.new(root, { minGridDistance: 20 });
    xRenderer.labels.template.setAll({ fontSize: 12, fill: am5.color(0x1d1d1f), fontWeight: "500" });
    xRenderer.grid.template.setAll({ strokeOpacity: 0.06 });

    const yRenderer = am5xy.AxisRendererY.new(root, {});
    yRenderer.labels.template.setAll({ fontSize: 11, fill: am5.color(0x6e6e73) });
    yRenderer.grid.template.setAll({ strokeOpacity: 0.08 });

    const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, { categoryField: "product", renderer: xRenderer })
    );
    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, { renderer: yRenderer, min: 0, max: 50, numberFormat: "#.0'%'" })
    );
    addAxisTitles(root, xAxis, yAxis, "Hardware Product Line", "Profit Margin (%)");

    const catalogSeries = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "Catalog Margin (MSRP vs Cost)",
            xAxis,
            yAxis,
            valueYField: "catalog_margin",
            categoryXField: "product",
            fill: am5.color(0x8e8e93),
            stroke: am5.color(0x8e8e93),
            interpolationDuration: 450,
            interpolationEasing: am5.ease.out(am5.ease.cubic),
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryX} Catalog Margin: {valueY.formatNumber('0.0')}% (MSRP ${unit_price} / Cost ${unit_cost})"
            })
        })
    );
    catalogSeries.columns.template.setAll({ cornerRadiusTL: 6, cornerRadiusTR: 6, strokeOpacity: 0 });

    const realizedSeries = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "Realized Net Margin",
            xAxis,
            yAxis,
            valueYField: "realized_margin",
            categoryXField: "product",
            fill: am5.color(0x34c759),
            stroke: am5.color(0x34c759),
            interpolationDuration: 450,
            interpolationEasing: am5.ease.out(am5.ease.cubic),
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryX} Realized Margin: {valueY.formatNumber('0.0')}%"
            })
        })
    );
    realizedSeries.columns.template.setAll({ cornerRadiusTL: 6, cornerRadiusTR: 6, strokeOpacity: 0 });

    const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
    legend.labels.template.setAll({ fontSize: 12, fill: am5.color(0x1d1d1f) });
    legend.data.setAll(chart.series.values);

    return { root, xAxis, catalogSeries, realizedSeries };
}

function updateMarginChart(data) {
    const isFirstLoad = !marginChartState;
    if (isFirstLoad) marginChartState = initMarginChart();

    const byProd = {};
    data.forEach(item => {
        if (!byProd[item.product]) {
            byProd[item.product] = {
                product: item.product,
                unit_price: item.unit_price,
                unit_cost: item.unit_cost,
                revenue: 0,
                net_profit: 0
            };
        }
        byProd[item.product].revenue += item.revenue;
        byProd[item.product].net_profit += item.net_profit;
    });

    const marginData = Object.values(byProd).map(p => ({
        ...p,
        catalog_margin: p.unit_price > 0 ? ((p.unit_price - p.unit_cost) / p.unit_price) * 100 : 0,
        realized_margin: p.revenue > 0 ? (p.net_profit / p.revenue) * 100 : 0
    }));

    marginChartState.xAxis.data.setAll(marginData);
    marginChartState.catalogSeries.data.setAll(marginData);
    marginChartState.realizedSeries.data.setAll(marginData);

    if (isFirstLoad) {
        marginChartState.catalogSeries.appear(500);
        marginChartState.realizedSeries.appear(500);
    }
}

/** ======================================================================== */
/** CHART 7: H1 vs. H2 Semi-Annual Comparison (Clustered Column Chart)       */
/** ======================================================================== */
function initHalfYearChart() {
    const root = am5.Root.new("halfYearChartDiv");
    root.setThemes([am5themes_Animated.new(root)]);
    applyCurrencyAbbreviation(root);

    const chart = root.container.children.push(
        am5xy.XYChart.new(root, { paddingLeft: 12, paddingRight: 16, layout: root.verticalLayout })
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
        am5xy.ValueAxis.new(root, { renderer: yRenderer, min: 0, numberFormat: "$#.0a" })
    );
    addAxisTitles(root, xAxis, yAxis, "Regional Retail Hub", "Gross Revenue (USD)");

    const h1Series = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "H1 Revenue (Jan–Jun)",
            xAxis,
            yAxis,
            valueYField: "h1_revenue",
            categoryXField: "branch",
            fill: am5.color(0x5ac8fa),
            stroke: am5.color(0x5ac8fa),
            interpolationDuration: 450,
            interpolationEasing: am5.ease.out(am5.ease.cubic),
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryX} — {name}: ${valueY.formatNumber('#,###')}"
            })
        })
    );
    h1Series.columns.template.setAll({ cornerRadiusTL: 6, cornerRadiusTR: 6, strokeOpacity: 0 });

    const h2Series = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "H2 Revenue (Jul–Dec)",
            xAxis,
            yAxis,
            valueYField: "h2_revenue",
            categoryXField: "branch",
            fill: am5.color(0x0071e3),
            stroke: am5.color(0x0071e3),
            interpolationDuration: 450,
            interpolationEasing: am5.ease.out(am5.ease.cubic),
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryX} — {name}: ${valueY.formatNumber('#,###')}"
            })
        })
    );
    h2Series.columns.template.setAll({ cornerRadiusTL: 6, cornerRadiusTR: 6, strokeOpacity: 0 });

    const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
    legend.labels.template.setAll({ fontSize: 12, fill: am5.color(0x1d1d1f) });
    legend.data.setAll(chart.series.values);

    return { root, xAxis, h1Series, h2Series };
}

function updateHalfYearChart(fullYearData) {
    const isFirstLoad = !halfYearChartState;
    if (isFirstLoad) halfYearChartState = initHalfYearChart();

    const byHub = {};
    fullYearData.forEach(item => {
        if (!byHub[item.branch]) {
            byHub[item.branch] = { branch: item.branch, h1_revenue: 0, h2_revenue: 0 };
        }
        if (item.month_num <= 6) {
            byHub[item.branch].h1_revenue += item.revenue;
        } else {
            byHub[item.branch].h2_revenue += item.revenue;
        }
    });

    const halfData = Object.values(byHub).sort((a, b) => b.h2_revenue - a.h2_revenue);
    halfYearChartState.xAxis.data.setAll(halfData);
    halfYearChartState.h1Series.data.setAll(halfData);
    halfYearChartState.h2Series.data.setAll(halfData);

    if (isFirstLoad) {
        halfYearChartState.h1Series.appear(500);
        halfYearChartState.h2Series.appear(500);
    }
}

function toggleExtendedSection() {
    const section = document.getElementById("extendedBenchmarksGrid");
    const checked = document.getElementById("chkExtendedCharts").checked;
    if (section) section.style.display = checked ? "grid" : "none";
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

/** Trigger browser download of filtered CSV slice */
function exportFilteredCSV() {
    const branch = encodeURIComponent(getRadioValue("branch"));
    const product = encodeURIComponent(getRadioValue("product"));
    const period = encodeURIComponent(getRadioValue("period"));
    window.location.href = `/api/export-csv?branch=${branch}&product=${product}&period=${period}`;
}

/** Fetch filtered data and refresh all KPIs and charts with graceful error/empty handling */
function loadDashboard() {
    updateSegmentedGliders();
    setStatusBanners({});
    setLoadingState(true);

    const branch = encodeURIComponent(getRadioValue("branch"));
    const product = encodeURIComponent(getRadioValue("product"));
    const period = encodeURIComponent(getRadioValue("period"));

    Promise.all([
        fetch(`/api/sales?branch=${branch}&product=${product}&period=${period}`).then(r => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
        }),
        fetch(`/api/sales?branch=${branch}&product=ALL&period=${period}`).then(r => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
        }),
        fetch(`/api/sales?branch=${branch}&product=${product}&period=ALL`).then(r => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
        })
    ])
        .then(([filteredData, hubAllProductsData, fullYearData]) => {
            setStatusBanners({ isEmpty: filteredData.length === 0 });
            updateKPIs(filteredData);
            updateBarChart(filteredData);
            updateLineChart(filteredData);
            updateDonutChart(hubAllProductsData);
            updateStackedChart(filteredData);
            updateEmployeeChart(hubAllProductsData);
            updateMarginChart(filteredData);
            updateHalfYearChart(fullYearData);
            toggleBarSeries();
        })
        .catch(err => {
            setStatusBanners({
                errorMessage: `Unable to load sales data from Flask API (${err.message}). Verify app.py is running.`
            });
        })
        .finally(() => {
            setTimeout(() => setLoadingState(false), 90);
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