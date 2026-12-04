let barRoot = null;
let lineRoot = null;

function getSelectedBranch() {
    const radios = document.getElementsByName("branch");
    for (let i = 0; i < radios.length; i++) {
        if (radios[i].checked) return radios[i].value;
    }
    return "ALL";
}

function drawBarChart(data) {
    if (barRoot) barRoot.dispose();

    barRoot = am5.Root.new("barChartDiv");
    barRoot.setThemes([am5themes_Animated.new(barRoot)]);

    let chart = barRoot.container.children.push(am5xy.XYChart.new(barRoot, {}));

    let xRenderer = am5xy.AxisRendererX.new(barRoot, { minGridDistance: 25 });
    xRenderer.labels.template.setAll({ rotation: -30, centerX: am5.p100 });

    let xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(barRoot, { categoryField: "label", renderer: xRenderer })
    );
    let yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(barRoot, { renderer: am5xy.AxisRendererY.new(barRoot, {}) })
    );

    let chartData = data.map(item => ({
        label: `${item.branch} - ${item.product} (${item.month})`,
        revenue: item.revenue,
        profit: item.profit
    }));

    xAxis.data.setAll(chartData);

    let rev = chart.series.push(
        am5xy.ColumnSeries.new(barRoot, {
            name: "Revenue", xAxis, yAxis, valueYField: "revenue", categoryXField: "label"
        })
    );
    rev.data.setAll(chartData);

    let prof = chart.series.push(
        am5xy.ColumnSeries.new(barRoot, {
            name: "Profit", xAxis, yAxis, valueYField: "profit", categoryXField: "label"
        })
    );
    prof.data.setAll(chartData);

    let legend = chart.children.push(am5.Legend.new(barRoot, {}));
    legend.data.setAll(chart.series.values);
}

function drawLineChart(data) {
    if (lineRoot) lineRoot.dispose();

    lineRoot = am5.Root.new("lineChartDiv");
    lineRoot.setThemes([am5themes_Animated.new(lineRoot)]);

    let chart = lineRoot.container.children.push(am5xy.XYChart.new(lineRoot, {}));

    let xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(lineRoot, {
            categoryField: "month",
            renderer: am5xy.AxisRendererX.new(lineRoot, {})
        })
    );
    let yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(lineRoot, { renderer: am5xy.AxisRendererY.new(lineRoot, {}) })
    );

    let totals = {};
    data.forEach(item => {
        totals[item.month] = (totals[item.month] || 0) + item.profit;
    });

    let lineData = Object.keys(totals).map(m => ({ month: m, profit: totals[m] }));
    xAxis.data.setAll(lineData);

    let series = chart.series.push(
        am5xy.LineSeries.new(lineRoot, {
            name: "Total Profit", xAxis, yAxis, valueYField: "profit", categoryXField: "month"
        })
    );
    series.bullets.push(() => am5.Bullet.new(lineRoot, {
        sprite: am5.Circle.new(lineRoot, { radius: 5, fill: series.get("fill") })
    }));
    series.data.setAll(lineData);
}

function loadDashboard() {
    const branch = encodeURIComponent(getSelectedBranch());
    fetch(`/api/sales?branch=${branch}`)
        .then(res => res.json())
        .then(data => {
            drawBarChart(data);
            drawLineChart(data);
        });
}

loadDashboard();
