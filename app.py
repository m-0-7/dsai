import sqlite3
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

def init_db():
    conn = sqlite3.connect("company.db")
    cur = conn.cursor()

    cur.execute("""
        CREATE TABLE IF NOT EXISTS sales_data (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            branch TEXT,
            product TEXT,
            month TEXT,
            revenue INTEGER,
            profit INTEGER
        )
    """)

    cur.execute("SELECT COUNT(*) FROM sales_data")
    count = cur.fetchone()[0]

    if count == 0:
        rows = [
            ("Cairo", "Laptops", "Jan", 50000, 12000),
            ("Cairo", "Phones", "Jan", 40000, 10000),
            ("Dubai", "Laptops", "Jan", 75000, 20000),
            ("Dubai", "Phones", "Jan", 65000, 18000),
            ("Berlin", "Laptops", "Jan", 60000, 15000),
            ("Berlin", "Phones", "Jan", 45000, 11000),
            ("Cairo", "Laptops", "Feb", 55000, 14000),
            ("Dubai", "Laptops", "Feb", 80000, 22000),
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

    conn = sqlite3.connect("company.db")
    cur = conn.cursor()

    if branch and branch != "ALL":
        cur.execute(
            "SELECT branch, product, month, revenue, profit FROM sales_data WHERE branch = ?",
            (branch,),
        )
    else:
        cur.execute(
            "SELECT branch, product, month, revenue, profit FROM sales_data"
        )

    data = cur.fetchall()
    conn.close()

    return jsonify([
        {
            "branch": row[0],
            "product": row[1],
            "month": row[2],
            "revenue": row[3],
            "profit": row[4],
        }
        for row in data
    ])

if __name__ == "__main__":
    init_db()
    app.run(debug=True)
