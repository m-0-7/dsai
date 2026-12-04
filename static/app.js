let barChartState = null;
let lineChartState = null;
const kpiCurrentValues = { revenue: 0, profit: 0, margin: 0, count: 0 };

function getSelectedBranch() {
    const checked = document.querySelector('input[name="branch"]:checked');
    return checked ? checked.value : "ALL";
}

function getSelectedProduct() {
    const checked = document.querySelector('input[name="product"]:checked');
    return checked ? checked.value : "ALL";
}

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

function updateKPIs(data) {
    const totalRevenue = data.reduce((sum, item) => sum + item.revenue, 0);
    const totalProfit = data.reduce((sum, item) => sum + item.profit, 0);
    const margin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

    animateValue("kpiRevenue", "revenue", totalRevenue, v => `$${Math.round(v).toLocaleString()}`);
    animateValue("kpiProfit", "profit", totalProfit, v => `$${Math.round(v).toLocaleString()}`);
    animateValue("kpiMargin", "margin", margin, v => `${v.toFixed(1)}%`);
    animateValue("kpiCount", "count", data.length, v => `${Math.round(v)}`);
}

function initBarChart() {
    const root = am5.Root.new("barChartDiv");
    root.setThemes([am5themes_Animated.new(root)]);

    const chart = root.container.children.push(
        am5xy.XYChart.new(root, {
            paddingLeft: 32,
            paddingRight: 16,
            layout: root.verticalLayout
        })
    );

    const cursor = chart.set("cursor", am5xy.XYCursor.new(root, { behavior: "none" }));
    cursor.lineY.set("visible", false);

    const xRenderer = am5xy.AxisRendererX.new(root, { minGridDistance: 18 });
    xRenderer.labels.template.setAll({
        rotation: -35,
        centerX: am5.p100,
        centerY: am5.p50,
        fontSize: 11,
        fill: am5.color(0x6e6e73)
    });
    xRenderer.grid.template.setAll({ strokeOpacity: 0.06 });

    const yRenderer = am5xy.AxisRendererY.new(root, {});
    yRenderer.labels.template.setAll({ fontSize: 11, fill: am5.color(0x6e6e73) });
    yRenderer.grid.template.setAll({ strokeOpacity: 0.08 });

    const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, { categoryField: "label", renderer: xRenderer })
    );
    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, { renderer: yRenderer })
    );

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
                labelText: "{name}: ${valueY.formatNumber('#,###')}"
            })
        })
    );
    revSeries.columns.template.setAll({
        cornerRadiusTL: 6,
        cornerRadiusTR: 6,
        strokeOpacity: 0
    });

    const profSeries = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "Net Profit",
            xAxis,
            yAxis,
            valueYField: "profit",
            categoryXField: "label",
            fill: am5.color(0x34c759),
            stroke: am5.color(0x34c759),
            interpolationDuration: 450,
            interpolationEasing: am5.ease.out(am5.ease.cubic),
            tooltip: am5.Tooltip.new(root, {
                labelText: "{name}: ${valueY.formatNumber('#,###')}"
            })
        })
    );
    profSeries.columns.template.setAll({
        cornerRadiusTL: 6,
        cornerRadiusTR: 6,
        strokeOpacity: 0
    });

    const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
    legend.labels.template.setAll({ fontSize: 12, fill: am5.color(0x1d1d1f) });
    legend.data.setAll(chart.series.values);

    return { root, xAxis, revSeries, profSeries };
}

function updateBarChart(data) {
    const isFirstLoad = !barChartState;
    if (isFirstLoad) {
        barChartState = initBarChart();
    }

    const chartData = data.map(item => ({
        label: `${item.branch} · ${item.product} (${item.month})`,
        revenue: item.revenue,
        profit: item.profit
    }));

    barChartState.xAxis.data.setAll(chartData);
    barChartState.revSeries.data.setAll(chartData);
    barChartState.profSeries.data.setAll(chartData);

    // Only play initial entrance animation once on first load
    if (isFirstLoad) {
        barChartState.revSeries.appear(500);
        barChartState.profSeries.appear(500);
    }
}

function initLineChart() {
    const root = am5.Root.new("lineChartDiv");
    root.setThemes([am5themes_Animated.new(root)]);

    const chart = root.container.children.push(
        am5xy.XYChart.new(root, {
            paddingLeft: 16,
            paddingRight: 24
        })
    );

    chart.set("cursor", am5xy.XYCursor.new(root, { behavior: "none" }));

    const xRenderer = am5xy.AxisRendererX.new(root, {});
    xRenderer.labels.template.setAll({ fontSize: 12, fill: am5.color(0x6e6e73) });
    xRenderer.grid.template.setAll({ strokeOpacity: 0.06 });

    const yRenderer = am5xy.AxisRendererY.new(root, {});
    yRenderer.labels.template.setAll({ fontSize: 11, fill: am5.color(0x6e6e73) });
    yRenderer.grid.template.setAll({ strokeOpacity: 0.08 });

    const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, { categoryField: "month", renderer: xRenderer })
    );
    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, { renderer: yRenderer })
    );

    const series = chart.series.push(
        am5xy.LineSeries.new(root, {
            name: "Net Profit",
            xAxis,
            yAxis,
            valueYField: "profit",
            categoryXField: "month",
            stroke: am5.color(0x0071e3),
            fill: am5.color(0x0071e3),
            interpolationDuration: 450,
            interpolationEasing: am5.ease.out(am5.ease.cubic),
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryX} Operating Profit: ${valueY.formatNumber('#,###')}"
            })
        })
    );

    series.strokes.template.setAll({ strokeWidth: 3 });
    series.bullets.push(() =>
        am5.Bullet.new(root, {
            sprite: am5.Circle.new(root, {
                radius: 6,
                fill: am5.color(0x0071e3),
                stroke: am5.color(0xffffff),
                strokeWidth: 2.5
            })
        })
    );

    return { root, xAxis, series };
}

function updateLineChart(data) {
    const isFirstLoad = !lineChartState;
    if (isFirstLoad) {
        lineChartState = initLineChart();
    }

    const monthOrder = ["Jan", "Feb"];
    const totals = {};
    data.forEach(item => {
        totals[item.month] = (totals[item.month] || 0) + item.profit;
    });

    const lineData = Object.keys(totals)
        .sort((a, b) => monthOrder.indexOf(a) - monthOrder.indexOf(b))
        .map(m => ({ month: m, profit: totals[m] }));

    lineChartState.xAxis.data.setAll(lineData);
    lineChartState.series.data.setAll(lineData);

    if (isFirstLoad) {
        lineChartState.series.appear(500);
    }
}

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

function loadDashboard() {
    updateSegmentedGliders();

    const boxes = document.querySelectorAll(".chart-box");
    boxes.forEach(b => (b.style.opacity = "0.35"));

    const branch = encodeURIComponent(getSelectedBranch());
    const product = encodeURIComponent(getSelectedProduct());

    fetch(`/api/sales?branch=${branch}&product=${product}`)
        .then(res => res.json())
        .then(data => {
            updateKPIs(data);
            updateBarChart(data);
            updateLineChart(data);
            setTimeout(() => {
                boxes.forEach(b => (b.style.opacity = "1"));
            }, 90);
        });
}

window.addEventListener("resize", updateSegmentedGliders);
window.addEventListener("DOMContentLoaded", () => {
    updateSegmentedGliders();
    loadDashboard();
});