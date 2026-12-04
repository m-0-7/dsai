import csv
import io
import os
import sqlite3
import zipfile
from flask import Flask, jsonify, render_template, request, send_file

app = Flask(__name__)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "company.db")


def get_db_connection():
    """Open a SQLite connection with Row access and foreign key enforcement."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db():
    """Create normalized 3NF tables (branches, products, sales) and seed realistic FY 2026 data."""
    conn = get_db_connection()
    cur = conn.cursor()

    # Skip seeding if normalized sales table already exists and contains 144 records
    cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='sales'")
    if cur.fetchone() is not None:
        cur.execute("SELECT COUNT(*) FROM sales")
        if cur.fetchone()[0] >= 144:
            conn.close()
            return

    # Rebuild clean normalized schema
    cur.execute("DROP TABLE IF EXISTS sales_data")
    cur.execute("DROP TABLE IF EXISTS sales")
    cur.execute("DROP TABLE IF EXISTS products")
    cur.execute("DROP TABLE IF EXISTS branches")

    # 1. Regional retail hubs dimension table
    cur.execute("""
        CREATE TABLE branches (
            branch_id INTEGER PRIMARY KEY AUTOINCREMENT,
            branch_name TEXT NOT NULL UNIQUE,
            country TEXT NOT NULL,
            region TEXT NOT NULL,
            employees INTEGER NOT NULL
        )
    """)

    # 2. Hardware product catalog dimension table
    cur.execute("""
        CREATE TABLE products (
            product_id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_name TEXT NOT NULL UNIQUE,
            category TEXT NOT NULL,
            unit_price REAL NOT NULL,
            unit_cost REAL NOT NULL
        )
    """)

    # 3. Monthly sales fact table linking branches and products via foreign keys
    cur.execute("""
        CREATE TABLE sales (
            sale_id INTEGER PRIMARY KEY AUTOINCREMENT,
            branch_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            year INTEGER NOT NULL,
            month_num INTEGER NOT NULL,
            month_name TEXT NOT NULL,
            units_sold INTEGER NOT NULL,
            revenue REAL NOT NULL,
            net_profit REAL NOT NULL,
            FOREIGN KEY (branch_id) REFERENCES branches(branch_id),
            FOREIGN KEY (product_id) REFERENCES products(product_id)
        )
    """)

    branches_seed = [
        ("Cupertino", "United States", "North America", 145),
        ("London", "United Kingdom", "Europe", 112),
        ("Tokyo", "Japan", "Asia-Pacific", 128),
        ("Dubai", "UAE", "Middle East", 96),
    ]
    cur.executemany(
        "INSERT INTO branches (branch_name, country, region, employees) VALUES (?, ?, ?, ?)",
        branches_seed,
    )

    products_seed = [
        ("iPhone", "Smartphone", 999.0, 610.0),
        ("MacBook", "Laptop", 1799.0, 1190.0),
        ("iPad", "Tablet", 799.0, 525.0),
    ]
    cur.executemany(
        "INSERT INTO products (product_name, category, unit_price, unit_cost) VALUES (?, ?, ?, ?)",
        products_seed,
    )

    cur.execute("SELECT branch_id, branch_name FROM branches")
    branch_map = {row["branch_name"]: row["branch_id"] for row in cur.fetchall()}

    cur.execute("SELECT product_id, product_name, unit_price, unit_cost FROM products")
    product_map = {
        row["product_name"]: (row["product_id"], row["unit_price"], row["unit_cost"])
        for row in cur.fetchall()
    }

    months = [
        (1, "Jan"), (2, "Feb"), (3, "Mar"), (4, "Apr"),
        (5, "May"), (6, "Jun"), (7, "Jul"), (8, "Aug"),
        (9, "Sep"), (10, "Oct"), (11, "Nov"), (12, "Dec"),
    ]

    # Distinct baseline monthly units per hub & product
    base_units = {
        ("Cupertino", "iPhone"): 152, ("Cupertino", "MacBook"): 72, ("Cupertino", "iPad"): 88,
        ("London", "iPhone"): 114, ("London", "MacBook"): 58, ("London", "iPad"): 66,
        ("Tokyo", "iPhone"): 138, ("Tokyo", "MacBook"): 60, ("Tokyo", "iPad"): 84,
        ("Dubai", "iPhone"): 108, ("Dubai", "MacBook"): 54, ("Dubai", "iPad"): 61,
    }

    # Hub-specific 12-month seasonality curves so regional trends differ realistically
    hub_seasonality = {
        "Cupertino": [0.96, 1.00, 1.05, 1.04, 1.10, 1.16, 1.12, 1.15, 1.36, 1.40, 1.48, 1.56],
        "London":    [0.92, 0.95, 1.02, 1.08, 1.11, 1.09, 1.04, 1.07, 1.22, 1.28, 1.44, 1.52],
        "Tokyo":     [1.06, 1.02, 1.24, 1.28, 1.14, 1.10, 1.18, 1.15, 1.26, 1.24, 1.32, 1.38],
        "Dubai":     [1.18, 1.15, 1.10, 1.02, 0.94, 0.88, 0.86, 0.92, 1.08, 1.24, 1.38, 1.46],
    }

    # Regional price & promotional discount multipliers so profit margins differ across hubs
    hub_price_factor = {
        "Cupertino": 1.00,  # US MSRP baseline
        "London":    1.05,  # UK regional pricing premium
        "Tokyo":     0.97,  # Back-to-school / carrier bundle discount
        "Dubai":     1.04,  # Flagship retail margin
    }
    product_promo_offset = {
        "iPhone":  0.01,
        "MacBook": -0.02,
        "iPad":    0.00,
    }

    sales_rows = []
    for m_num, m_name in months:
        for (b_name, p_name), base_u in base_units.items():
            b_id = branch_map[b_name]
            p_id, base_price, unit_cost = product_map[p_name]

            # Apply hub seasonality + subtle product-specific wave
            season = hub_seasonality[b_name][m_num - 1]
            product_wave = 1.0 + (0.04 if (p_name == "MacBook" and m_num in (8, 9)) else 0.0)
            units = int(round(base_u * season * product_wave))

            # Effective realized selling price per unit after regional/promotional adjustments
            effective_price = base_price * (hub_price_factor[b_name] + product_promo_offset[p_name])
            revenue = round(units * effective_price, 2)
            net_profit = round(units * (effective_price - unit_cost), 2)

            sales_rows.append((b_id, p_id, 2026, m_num, m_name, units, revenue, net_profit))

    cur.executemany(
        """
        INSERT INTO sales (branch_id, product_id, year, month_num, month_name, units_sold, revenue, net_profit)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        sales_rows,
    )

    conn.commit()
    conn.close()


# Build database on module load so both `python app.py` and `flask run` work immediately
init_db()


def build_filtered_query(branch, product, period):
    """Build parameterized SQL JOIN query for branch, product, and reporting half filters."""
    query = """
        SELECT
            s.sale_id,
            b.branch_name AS branch,
            b.country,
            b.region,
            b.employees,
            p.product_name AS product,
            p.category,
            p.unit_price,
            p.unit_cost,
            s.year,
            s.month_num,
            s.month_name,
            s.units_sold,
            s.revenue,
            s.net_profit
        FROM sales s
        JOIN branches b ON s.branch_id = b.branch_id
        JOIN products p ON s.product_id = p.product_id
        WHERE 1 = 1
    """
    params = []

    if branch and branch != "ALL":
        query += " AND b.branch_name = ?"
        params.append(branch)

    if product and product != "ALL":
        query += " AND p.product_name = ?"
        params.append(product)

    if period == "H1":
        query += " AND s.month_num BETWEEN 1 AND 6"
    elif period == "H2":
        query += " AND s.month_num BETWEEN 7 AND 12"

    query += " ORDER BY s.year ASC, s.month_num ASC, b.branch_id ASC, p.product_id ASC"
    return query, params


@app.route("/")
def index():
    """Render the Apple Inc. Global Retail Performance dashboard."""
    return render_template("dashboard.html")


@app.route("/api/sales")
def get_sales():
    """Return filtered joined sales records as JSON."""
    branch = request.args.get("branch", "ALL")
    product = request.args.get("product", "ALL")
    period = request.args.get("period", "ALL")

    query, params = build_filtered_query(branch, product, period)
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute(query, params)
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()
    return jsonify(rows)


@app.route("/api/export-csv")
def export_filtered_csv():
    """Download the currently filtered sales dataset as a clean CSV file (always includes headers)."""
    branch = request.args.get("branch", "ALL")
    product = request.args.get("product", "ALL")
    period = request.args.get("period", "ALL")

    query, params = build_filtered_query(branch, product, period)
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute(query, params)
    rows = [dict(r) for r in cur.fetchall()]
    fieldnames = [desc[0] for desc in cur.description]
    conn.close()

    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    if rows:
        writer.writerows(rows)

    mem = io.BytesIO(output.getvalue().encode("utf-8"))
    mem.seek(0)
    return send_file(
        mem,
        mimetype="text/csv",
        as_attachment=True,
        download_name=f"apple_retail_{branch}_{product}_{period}.csv".lower(),
    )


@app.route("/api/tables")
def get_tables():
    """Return normalized database tables for the Database Tables inspector view."""
    conn = get_db_connection()
    cur = conn.cursor()

    cur.execute("SELECT * FROM branches ORDER BY branch_id")
    branches = [dict(r) for r in cur.fetchall()]

    cur.execute("SELECT * FROM products ORDER BY product_id")
    products = [dict(r) for r in cur.fetchall()]

    cur.execute("""
        SELECT
            s.sale_id, b.branch_name, p.product_name, s.year,
            s.month_num, s.month_name, s.units_sold, s.revenue, s.net_profit
        FROM sales s
        JOIN branches b ON s.branch_id = b.branch_id
        JOIN products p ON s.product_id = p.product_id
        ORDER BY s.sale_id ASC
    """)
    sales = [dict(r) for r in cur.fetchall()]
    conn.close()

    return jsonify({"branches": branches, "products": products, "sales": sales})


@app.route("/api/source")
def get_source_code():
    """Return commented application source files for in-dashboard inspection."""
    target_files = [
        "app.py",
        os.path.join("templates", "dashboard.html"),
        os.path.join("static", "app.js"),
        os.path.join("static", "style.css"),
        "requirements.txt",
    ]
    result = {}
    for rel_path in target_files:
        full_path = os.path.join(BASE_DIR, rel_path)
        if os.path.exists(full_path):
            with open(full_path, "r", encoding="utf-8") as f:
                result[rel_path.replace("\\", "/")] = f.read()
    return jsonify(result)


@app.route("/download-source")
def download_source_zip():
    """Package clean source code (excluding __pycache__ and company.db) into a downloadable ZIP."""
    memory_file = io.BytesIO()
    include_paths = [
        "app.py",
        "requirements.txt",
        "README.md",
        os.path.join("templates", "dashboard.html"),
        os.path.join("static", "app.js"),
        os.path.join("static", "style.css"),
    ]
    with zipfile.ZipFile(memory_file, "w", zipfile.ZIP_DEFLATED) as zf:
        for rel_path in include_paths:
            full_path = os.path.join(BASE_DIR, rel_path)
            if os.path.exists(full_path):
                zf.write(full_path, arcname=rel_path.replace("\\", "/"))
    memory_file.seek(0)
    return send_file(
        memory_file,
        mimetype="application/zip",
        as_attachment=True,
        download_name="apple_enterprise_dashboard_source.zip",
    )


if __name__ == "__main__":
    app.run(debug=True)