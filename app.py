import os
import sqlite3
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)
DB_PATH = "company.db"


def init_db():
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()

    cur.execute("""
        CREATE TABLE IF NOT EXISTS sales_data (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            branch TEXT NOT NULL,
            product TEXT NOT NULL,
            month TEXT NOT NULL,
            revenue INTEGER NOT NULL,
            profit INTEGER NOT NULL
        )
    """)

    cur.execute("SELECT COUNT(*) FROM sales_data")
    count = cur.fetchone()[0]

    # Seed balanced dataset across all 3 branches, 2 products, and 2 months (12 records)
    if count == 0:
        rows = [
            # January (6 records)
            ("Cairo", "Laptops", "Jan", 50000, 12000),
            ("Cairo", "Phones", "Jan", 40000, 10000),
            ("Dubai", "Laptops", "Jan", 75000, 20000),
            ("Dubai", "Phones", "Jan", 65000, 18000),
            ("Berlin", "Laptops", "Jan", 60000, 15000),
            ("Berlin", "Phones", "Jan", 45000, 11000),
            # February (6 records - balanced across all branches & products)
            ("Cairo", "Laptops", "Feb", 55000, 14000),
            ("Cairo", "Phones", "Feb", 44000, 11500),
            ("Dubai", "Laptops", "Feb", 80000, 22000),
            ("Dubai", "Phones", "Feb", 70000, 19500),
            ("Berlin", "Laptops", "Feb", 64000, 16500),
            ("Berlin", "Phones", "Feb", 52000, 13000),
        ]
        cur.executemany(
            "INSERT INTO sales_data (branch, product, month, revenue, profit) VALUES (?, ?, ?, ?, ?)",
            rows,
        )
        conn.commit()

    conn.close()


@app.route("/")
def index():
    return render_template("dashboard.html")


@app.route("/api/sales")
def get_sales():
    branch = request.args.get("branch", "ALL")
    product = request.args.get("product", "ALL")

    query = "SELECT branch, product, month, revenue, profit FROM sales_data WHERE 1=1"
    params = []

    if branch and branch != "ALL":
        query += " AND branch = ?"
        params.append(branch)

    if product and product != "ALL":
        query += " AND product = ?"
        params.append(product)

    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute(query, params)
    rows = cur.fetchall()
    conn.close()

    return jsonify([
        {
            "branch": r[0],
            "product": r[1],
            "month": r[2],
            "revenue": r[3],
            "profit": r[4],
        }
        for r in rows
    ])


if __name__ == "__main__":
    init_db()
    app.run(debug=True)