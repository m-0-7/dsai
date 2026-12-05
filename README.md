# Apple Global Retail Performance Dashboard

**DSAI 203 – Data Integration and Visualization | Fall 2026**  
Zewail City of Science, Technology and Innovation  
Enterprise option: Multinational company

## Overview

An interactive dashboard for the VP of Global Retail Operations to compare sales, profitability, product performance and employee productivity across Cupertino, London, Tokyo and Dubai. The application uses a synthetic FY 2026 dataset (144 monthly sales records for three products across four hubs). It is an academic demonstration, not official Apple financial data.

## Live demo

[Open the dashboard on Render](https://dsai-ibl4.onrender.com/)

The hosted Flask backend provides enterprise data from SQLite through HTTP API endpoints. No local installation is needed to use the hosted dashboard. The free hosting service may take a short time to wake up after inactivity.

## Features

- Seven interactive amCharts 5 charts: revenue vs. profit, monthly profit, product revenue share, hardware units sold, revenue per employee, catalog vs. realized margin, and H1 vs. H2 revenue.
- KPI cards, branch/product/period filters and chart visibility controls.
- Database Tables and Source Code views.
- Filtered CSV export and downloadable application source code.

## Technologies

Python, Flask, SQLite, HTML, CSS, JavaScript, amCharts 5, Gunicorn and Render.

## Run locally

Requirements: Python 3, pip and a web browser. Git is optional if downloading the repository ZIP.

```bash
git clone https://github.com/m-0-7/dsai.git
cd dsai
python -m venv .venv
```

Activate the virtual environment:

- Windows PowerShell: `.\.venv\Scripts\Activate.ps1`
- macOS/Linux: `source .venv/bin/activate`

Install dependencies and start the application:

```bash
python -m pip install -r requirements.txt
python app.py
```

Open http://127.0.0.1:5000/ in your browser. On macOS/Linux, use `python3` if `python` is unavailable before activation. Stop the server with Ctrl+C.

The SQLite file `company.db` is initialized automatically. There is no separate database server to install. Keep the `static` and `templates` folders intact, including the local amCharts assets.

## Using the dashboard

Choose a retail hub, product and reporting period using the radio buttons. Use the checkboxes to show or hide chart series and optional analyses. The Database Tables tab displays the underlying records; the Source Code tab displays the implementation. Use Export Filtered CSV to download the selected sales records.

Some benchmark charts deliberately retain a wider data scope: product share and productivity retain all products, and the half-year comparison retains both halves. The profit labeled “net profit” is modeled revenue minus product cost, not profit after all operating expenses and taxes.

## Project structure

```text
 dsai/
 ├── app.py                 # Flask routes, database setup and SQL queries
 ├── requirements.txt       # Python dependencies
 ├── README.md
 ├── templates/
 │   └── dashboard.html     # Dashboard layout
 ├── static/
 │   ├── app.js             # Charts, filters and API requests
 │   ├── style.css          # Interface styling
 │   └── vendor/amcharts5/  # Local chart library
 └── company.db             # Generated when the application starts
```

## Database and API

SQLite contains `branches`, `products` and `sales`. Foreign keys link each sale to its branch and product. Flask uses parameterized SQL joins and returns JSON to JavaScript, which updates the charts.

| Route | Purpose |
| --- | --- |
| `/` | Dashboard |
| `/api/sales` | Filtered sales JSON |
| `/api/tables` | Database records |
| `/api/source` | Application source |
| `/api/export-csv` | Filtered CSV |
| `/download-source` | Source ZIP |

## Remote deployment

The project is configured for a Render Python web service connected to the GitHub repository. Use the following settings when redeploying:

- Branch: `main`
- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn app:app --bind 0.0.0.0:$PORT`

Render supplies the port automatically. The seed database can be recreated at startup, so a separate persistent database service is not required for this read-only demonstration.
