let barRoot = null;
let lineRoot = null;

function getSelectedBranch() {
    const checked = document.querySelector('input[name="branch"]:checked');
    return checked ? checked.value : "ALL";
}

function getSelectedProduct() {
    const select = document.getElementById("productFilter");
    return select ? select.value : "ALL";
}

function updateKPIs(data) {
    const totalRevenue = data.reduce((sum, item) => sum + item.revenue, 0);
    const totalProfit = data.reduce((sum, item) => sum + item.profit, 0);
    const margin = totalRevenue > 0 ? ((totalProfit / totalRevenue) * 100).toFixed(1) : "0.0";

    document.getElementById("kpiRevenue").textContent = `$${totalRevenue.toLocaleString()}`;
    document.getElementById("kpiProfit").textContent = `$${totalProfit.toLocaleString()}`;
    document.getElementById("kpiMargin").textContent = `${margin}%`;
    document.getElementById("kpiCount").textContent = data.length;
}

function drawBarChart(data) {
    if (barRoot) barRoot.dispose();

    barRoot = am5.Root.new("barChartDiv");
    barRoot.setThemes([am5themes_Animated.new(barRoot)]);

    // Added paddingLeft so rotated leftmost X-axis labels never clip near card border
    const chart = barRoot.container.children.push(
        am5xy.XYChart.new(barRoot, {
            paddingLeft: 28,
            paddingRight: 16,
            layout: barRoot.verticalLayout
        })
    );

    const cursor = chart.set("cursor", am5xy.XYCursor.new(barRoot, { behavior: "none" }));
    cursor.lineY.set("visible", false);

    const xRenderer = am5xy.AxisRendererX.new(barRoot, { minGridDistance: 20 });
    xRenderer.labels.template.setAll({
        rotation: -35,
        centerX: am5.p100,
        centerY: am5.p50,
        fontSize: 11
    });

    const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(barRoot, { categoryField: "label", renderer: xRenderer })
    );
    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(barRoot, { renderer: am5xy.AxisRendererY.new(barRoot, {}) })
    );

    const chartData = data.map(item => ({
        label: `${item.branch} - ${item.product} (${item.month})`,
        revenue: item.revenue,
        profit: item.profit
    }));

    xAxis.data.setAll(chartData);

    const revSeries = chart.series.push(
        am5xy.ColumnSeries.new(barRoot, {
            name: "Revenue",
            xAxis,
            yAxis,
            valueYField: "revenue",
            categoryXField: "label",
            tooltip: am5.Tooltip.new(barRoot, {
                labelText: "{name}: ${valueY.formatNumber('#,###')}"
            })
        })
    );
    revSeries.data.setAll(chartData);

    const profSeries = chart.series.push(
        am5xy.ColumnSeries.new(barRoot, {
            name: "Profit",
            xAxis,
            yAxis,
            valueYField: "profit",
            categoryXField: "label",
            tooltip: am5.Tooltip.new(barRoot, {
                labelText: "{name}: ${valueY.formatNumber('#,###')}"
            })
        })
    );
    profSeries.data.setAll(chartData);

    const legend = chart.children.push(am5.Legend.new(barRoot, { centerX: am5.p50, x: am5.p50 }));
    legend.data.setAll(chart.series.values);
}

function drawLineChart(data) {
    if (lineRoot) lineRoot.dispose();

    lineRoot = am5.Root.new("lineChartDiv");
    lineRoot.setThemes([am5themes_Animated.new(lineRoot)]);

    const chart = lineRoot.container.children.push(
        am5xy.XYChart.new(lineRoot, {
            paddingLeft: 16,
            paddingRight: 20
        })
    );

    chart.set("cursor", am5xy.XYCursor.new(lineRoot, { behavior: "none" }));

    const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(lineRoot, {
            categoryField: "month",
            renderer: am5xy.AxisRendererX.new(lineRoot, {})
        })
    );
    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(lineRoot, { renderer: am5xy.AxisRendererY.new(lineRoot, {}) })
    );

    const monthOrder = ["Jan", "Feb"];
    const totals = {};
    data.forEach(item => {
        totals[item.month] = (totals[item.month] || 0) + item.profit;
    });

    const lineData = Object.keys(totals)
        .sort((a, b) => monthOrder.indexOf(a) - monthOrder.indexOf(b))
        .map(m => ({ month: m, profit: totals[m] }));

    xAxis.data.setAll(lineData);

    const series = chart.series.push(
        am5xy.LineSeries.new(lineRoot, {
            name: "Total Profit",
            xAxis,
            yAxis,
            valueYField: "profit",
            categoryXField: "month",
            tooltip: am5.Tooltip.new(lineRoot, {
                labelText: "{categoryX} Total Profit: ${valueY.formatNumber('#,###')}"
            })
        })
    );

    series.strokes.template.setAll({ strokeWidth: 3 });
    series.bullets.push(() =>
        am5.Bullet.new(lineRoot, {
            sprite: am5.Circle.new(lineRoot, {
                radius: 6,
                fill: series.get("fill"),
                stroke: am5.color(0xffffff),
                strokeWidth: 2
            })
        })
    );
    series.data.setAll(lineData);
}

function loadDashboard() {
    const branch = encodeURIComponent(getSelectedBranch());
    const product = encodeURIComponent(getSelectedProduct());

    fetch(`/api/sales?branch=${branch}&product=${product}`)
        .then(res => res.json())
        .then(data => {
            updateKPIs(data);
            drawBarChart(data);
            drawLineChart(data);
        });
}

loadDashboard();