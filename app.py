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

    # Check if Apple data is already seeded; if old non-Apple data exists, refresh it
    cur.execute("SELECT COUNT(*) FROM sales_data WHERE product IN ('iPhone', 'MacBook', 'iPad')")
    apple_count = cur.fetchone()[0]

    if apple_count == 0:
        cur.execute("DELETE FROM sales_data")
        rows = [
            # January
            ("Cupertino", "iPhone", "Jan", 145000, 52000),
            ("Cupertino", "MacBook", "Jan", 110000, 36000),
            ("Cupertino", "iPad", "Jan", 68000, 21000),
            ("London", "iPhone", "Jan", 120000, 42000),
            ("London", "MacBook", "Jan", 92000, 29000),
            ("London", "iPad", "Jan", 54000, 16500),
            ("Tokyo", "iPhone", "Jan", 132000, 47000),
            ("Tokyo", "MacBook", "Jan", 98000, 31500),
            ("Tokyo", "iPad", "Jan", 61000, 19000),
            ("Dubai", "iPhone", "Jan", 115000, 41000),
            ("Dubai", "MacBook", "Jan", 88000, 28000),
            ("Dubai", "iPad", "Jan", 50000, 15500),
            # February
            ("Cupertino", "iPhone", "Feb", 158000, 57500),
            ("Cupertino", "MacBook", "Feb", 118000, 39000),
            ("Cupertino", "iPad", "Feb", 72000, 22500),
            ("London", "iPhone", "Feb", 128000, 45500),
            ("London", "MacBook", "Feb", 97000, 31000),
            ("London", "iPad", "Feb", 58000, 18000),
            ("Tokyo", "iPhone", "Feb", 140000, 50500),
            ("Tokyo", "MacBook", "Feb", 105000, 34000),
            ("Tokyo", "iPad", "Feb", 65000, 20500),
            ("Dubai", "iPhone", "Feb", 124000, 44500),
            ("Dubai", "MacBook", "Feb", 94000, 30000),
            ("Dubai", "iPad", "Feb", 55000, 17200),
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