import io
import os
import sqlite3
import zipfile
from flask import Flask, jsonify, render_template, request, send_file

app = Flask(__name__)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "company.db")


def get_db_connection():
    """Create a SQLite connection with foreign key enforcement enabled."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db():
    """Initialize normalized 3NF schema (branches, products, sales) and seed 12 months of Apple retail data."""
    conn = get_db_connection()
    cur = conn.cursor()

    # Check if normalized tables already exist and are populated
    cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='sales'")
    has_sales_table = cur.fetchone() is not None

    if has_sales_table:
        cur.execute("SELECT COUNT(*) FROM sales")
        if cur.fetchone()[0] > 0:
            conn.close()
            return

    # Drop legacy flat table if upgrading from v1
    cur.execute("DROP TABLE IF EXISTS sales_data")
    cur.execute("DROP TABLE IF EXISTS sales")
    cur.execute("DROP TABLE IF EXISTS products")
    cur.execute("DROP TABLE IF EXISTS branches")

    # 1. Branches dimension table (includes branch metadata and employee headcount)
    cur.execute("""
        CREATE TABLE branches (
            branch_id INTEGER PRIMARY KEY AUTOINCREMENT,
            branch_name TEXT NOT NULL UNIQUE,
            country TEXT NOT NULL,
            region TEXT NOT NULL,
            employees INTEGER NOT NULL
        )
    """)

    # 2. Products dimension table (includes retail unit price and manufacturing unit cost)
    cur.execute("""
        CREATE TABLE products (
            product_id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_name TEXT NOT NULL UNIQUE,
            category TEXT NOT NULL,
            unit_price REAL NOT NULL,
            unit_cost REAL NOT NULL
        )
    """)

    # 3. Sales fact table with foreign keys, numeric month (1-12), units sold, revenue, and net profit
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

    # Seed Branches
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

    # Seed Products
    products_seed = [
        ("iPhone", "Smartphone", 999.0, 620.0),
        ("MacBook", "Laptop", 1799.0, 1180.0),
        ("iPad", "Tablet", 799.0, 510.0),
    ]
    cur.executemany(
        "INSERT INTO products (product_name, category, unit_price, unit_cost) VALUES (?, ?, ?, ?)",
        products_seed,
    )

    # Map IDs and pricing for deterministic 12-month (FY 2026) transactional generation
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

    # Realistic base monthly units per hub & product + seasonal growth curve (Q4 holiday spike)
    base_units = {
        ("Cupertino", "iPhone"): 145, ("Cupertino", "MacBook"): 68, ("Cupertino", "iPad"): 85,
        ("London", "iPhone"): 118, ("London", "MacBook"): 56, ("London", "iPad"): 70,
        ("Tokyo", "iPhone"): 132, ("Tokyo", "MacBook"): 62, ("Tokyo", "iPad"): 78,
        ("Dubai", "iPhone"): 110, ("Dubai", "MacBook"): 52, ("Dubai", "iPad"): 64,
    }
    seasonal_factors = [1.00, 1.04, 1.08, 1.06, 1.12, 1.15, 1.14, 1.18, 1.28, 1.32, 1.42, 1.50]

    sales_rows = []
    for m_num, m_name in months:
        factor = seasonal_factors[m_num - 1]
        for (b_name, p_name), base_u in base_units.items():
            b_id = branch_map[b_name]
            p_id, price, cost = product_map[p_name]
            units = int(round(base_u * factor))
            revenue = round(units * price, 2)
            net_profit = round(units * (price - cost), 2)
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


# Initialize SQLite database at module startup so both `python app.py` and `flask run` work
init_db()


@app.route("/")
def index():
    """Render the main Apple Executive Analytics Dashboard."""
    return render_template("dashboard.html")


@app.route("/api/sales")
def get_sales():
    """Return joined sales records filtered by branch, product, and reporting half (H1/H2/ALL)."""
    branch = request.args.get("branch", "ALL")
    product = request.args.get("product", "ALL")
    period = request.args.get("period", "ALL")  # ALL, H1 (months 1-6), H2 (months 7-12)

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

    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute(query, params)
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()

    return jsonify(rows)


@app.route("/api/tables")
def get_tables():
    """Return normalized database tables (branches, products, sales sample) for report snapshots."""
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
    """Serve project source files so TAs can inspect code directly inside the dashboard."""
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
    """Bundle and download the complete application source code as a ZIP archive."""
    memory_file = io.BytesIO()
    include_paths = [
        "app.py",
        "requirements.txt",
        "README.md",
        os.path.join("templates", "dashboard.html"),
        os.path.join("static", "app.js"),
        os.path.join("static", "style.css"),
        os.path.join("static", "apple-logo.svg"),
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