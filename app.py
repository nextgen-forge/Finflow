"""
Finance Dashboard — Python Flask Backend
=========================================
REST API for managing transactions, budgets, goals, and analytics.
Run:  pip install -r requirements.txt
      python app.py
"""

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
import sqlite3, os, csv, io, logging
from datetime import datetime, date, timedelta
from collections import defaultdict
import random, math

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

HERE = os.path.dirname(__file__)
# In this repo layout, the frontend files live alongside `app.py`.
# Serve `index.html`, `style.css`, and `app.js` from this directory.
app = Flask(__name__, static_folder=HERE, static_url_path="")
CORS(app)

DB = os.path.join(os.path.dirname(__file__), "finance.db")

# ── Database helpers ────────────────────────────────────────────────────────

def db():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def init_db():
    c = db()
    c.executescript("""
        CREATE TABLE IF NOT EXISTS transactions (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            type        TEXT NOT NULL CHECK(type IN ('income','expense')),
            amount      REAL NOT NULL CHECK(amount > 0),
            category    TEXT NOT NULL,
            description TEXT DEFAULT '',
            date        TEXT NOT NULL,
            created_at  TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS budgets (
            id        INTEGER PRIMARY KEY AUTOINCREMENT,
            category  TEXT NOT NULL UNIQUE,
            amount    REAL NOT NULL CHECK(amount > 0),
            month     TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS goals (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            name        TEXT NOT NULL,
            target      REAL NOT NULL,
            saved       REAL NOT NULL DEFAULT 0,
            deadline    TEXT,
            icon        TEXT DEFAULT '🎯',
            created_at  TEXT NOT NULL
        );
    """)
    c.commit()

    # Seed sample data if empty
    row = c.execute("SELECT COUNT(*) FROM transactions").fetchone()[0]
    if row == 0:
        _seed(c)
    c.close()

def _seed(c):
    logger.info("Seeding database with sample data...")
    today = date.today()
    categories_exp = ["Food","Transport","Housing","Entertainment","Health","Shopping","Utilities","Education","Travel","Subscription"]
    categories_inc = ["Salary","Freelance","Investment","Gift","Bonus"]
    random.seed(42)
    rows = []
    
    # Seed 12 months for better charts
    for m in range(11, -1, -1):
        ref = date(today.year, today.month, 1) - timedelta(days=m*30)
        # Periodic income
        rows.append(("income", 4000 + random.randint(-100,500), "Salary",
                     "Monthly salary", str(ref.replace(day=1)), datetime.now().isoformat()))
        
        if random.random() > 0.4:
            rows.append(("income", random.randint(300,1200), "Freelance",
                         "Project payment", str(ref.replace(day=random.randint(5,25))), datetime.now().isoformat()))
        
        if m % 3 == 0: # Quarterly bonus
            rows.append(("income", random.randint(500,1500), "Bonus",
                         "Quarterly performance bonus", str(ref.replace(day=28)), datetime.now().isoformat()))

        # expenses (12-20 per month for more density)
        for _ in range(random.randint(12, 20)):
            cat = random.choice(categories_exp)
            amt = round(random.uniform(5, 600), 2)
            day = random.randint(1, 28)
            rows.append(("expense", amt, cat, f"{cat} expense",
                         str(ref.replace(day=day)), datetime.now().isoformat()))
            
    c.executemany(
        "INSERT INTO transactions(type,amount,category,description,date,created_at) VALUES(?,?,?,?,?,?)",
        rows
    )
    # Budgets
    budgets = [("Food",600,""),("Transport",250,""),("Entertainment",200,""),
               ("Shopping",400,""),("Utilities",200,""),("Health",150,""),("Travel",300,"")]
    ym = today.strftime("%Y-%m")
    c.executemany("INSERT OR IGNORE INTO budgets(category,amount,month) VALUES(?,?,?)",
                  [(b[0], b[1], ym) for b in budgets])
    # Goals
    goals = [
        ("Emergency Fund", 15000, 4500, str(date(today.year+1, 12, 1)), "🛡️"),
        ("Tokyo Trip", 5000, 1200, str(date(today.year+1, 4, 1)), "⛩️"),
        ("Custom PC", 2500, 1800, str(date(today.year, today.month+3 if today.month<=9 else 12, 1)), "🖥️"),
    ]
    for g in goals:
        c.execute("INSERT INTO goals(name,target,saved,deadline,icon,created_at) VALUES(?,?,?,?,?,?)",
                  (g[0], g[1], g[2], g[3], g[4], datetime.now().isoformat()))
    c.commit()
    logger.info("Seeding complete.")

# ── Serve frontend ──────────────────────────────────────────────────────────

@app.route("/")
def index():
    return send_from_directory(app.static_folder, "index.html")

# ── Transactions ────────────────────────────────────────────────────────────

@app.route("/api/transactions", methods=["GET"])
def get_transactions():
    c = db()
    q = "SELECT * FROM transactions WHERE 1=1"
    params = []
    for key in ("type","category"):
        val = request.args.get(key)
        if val:
            q += f" AND {key}=?"; params.append(val)
    month = request.args.get("month")
    if month:
        q += " AND date LIKE ?"; params.append(f"{month}%")
    q += " ORDER BY date DESC LIMIT 200"
    rows = [dict(r) for r in c.execute(q, params).fetchall()]
    c.close()
    return jsonify(rows)

@app.route("/api/transactions", methods=["POST"])
def add_transaction():
    d = request.get_json()
    required = ["type","amount","category","date"]
    for f in required:
        if not d.get(f):
            return jsonify({"error": f"{f} is required"}), 400
    try:
        amt = float(d["amount"])
        assert amt > 0
    except Exception as e:
        logger.error(f"Error adding transaction: {e}")
        return jsonify({"error": "amount must be a positive number"}), 400

    c = db()
    cur = c.execute(
        "INSERT INTO transactions(type,amount,category,description,date,created_at) VALUES(?,?,?,?,?,?)",
        (d["type"], amt, d["category"], d.get("description",""), d["date"], datetime.now().isoformat())
    )
    c.commit()
    row = dict(c.execute("SELECT * FROM transactions WHERE id=?", (cur.lastrowid,)).fetchone())
    c.close()
    return jsonify(row), 201

@app.route("/api/transactions/<int:tid>", methods=["DELETE"])
def delete_transaction(tid):
    c = db()
    if not c.execute("SELECT id FROM transactions WHERE id=?", (tid,)).fetchone():
        return jsonify({"error": "Not found"}), 404
    c.execute("DELETE FROM transactions WHERE id=?", (tid,))
    c.commit(); c.close()
    return jsonify({"ok": True})

# ── Analytics ───────────────────────────────────────────────────────────────

@app.route("/api/analytics/summary")
def summary():
    month = request.args.get("month", date.today().strftime("%Y-%m"))
    c = db()
    def total(typ, m):
        r = c.execute("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE type=? AND date LIKE ?",
                      (typ, f"{m}%")).fetchone()[0]
        return round(r, 2)

    income  = total("income",  month)
    expense = total("expense", month)

    # Previous month
    y, mo = map(int, month.split("-"))
    mo -= 1
    if mo == 0: mo = 12; y -= 1
    prev = f"{y:04d}-{mo:02d}"
    prev_income  = total("income",  prev)
    prev_expense = total("expense", prev)

    def pct_change(cur, prev):
        if prev == 0: return 0
        return round((cur - prev) / prev * 100, 1)

    c.close()
    return jsonify({
        "month":          month,
        "income":         income,
        "expense":        expense,
        "savings":        round(income - expense, 2),
        "savings_rate":   round((income - expense) / income * 100, 1) if income else 0,
        "income_change":  pct_change(income, prev_income),
        "expense_change": pct_change(expense, prev_expense),
    })

@app.route("/api/analytics/monthly")
def monthly_trend():
    c = db()
    rows = c.execute("""
        SELECT strftime('%Y-%m', date) AS month,
               type, ROUND(SUM(amount),2) AS total
        FROM transactions
        GROUP BY month, type
        ORDER BY month
    """).fetchall()
    c.close()

    data = defaultdict(lambda: {"income": 0, "expense": 0})
    for r in rows:
        data[r["month"]][r["type"]] = r["total"]

    months = sorted(data.keys())[-12:]
    return jsonify([{"month": m, **data[m]} for m in months])

@app.route("/api/analytics/categories")
def category_breakdown():
    month = request.args.get("month", date.today().strftime("%Y-%m"))
    c = db()
    rows = c.execute("""
        SELECT category, ROUND(SUM(amount),2) AS total
        FROM transactions
        WHERE type='expense' AND date LIKE ?
        GROUP BY category
        ORDER BY total DESC
    """, (f"{month}%",)).fetchall()
    c.close()
    return jsonify([dict(r) for r in rows])

@app.route("/api/analytics/daily")
def daily_spending():
    month = request.args.get("month", date.today().strftime("%Y-%m"))
    c = db()
    rows = c.execute("""
        SELECT date, ROUND(SUM(amount),2) AS total
        FROM transactions
        WHERE type='expense' AND date LIKE ?
        GROUP BY date ORDER BY date
    """, (f"{month}%",)).fetchall()
    c.close()
    return jsonify([dict(r) for r in rows])

# ── Budgets ─────────────────────────────────────────────────────────────────

@app.route("/api/budgets", methods=["GET"])
def get_budgets():
    month = request.args.get("month", date.today().strftime("%Y-%m"))
    c = db()
    budgets = {r["category"]: dict(r) for r in
               c.execute("SELECT * FROM budgets WHERE month=?", (month,)).fetchall()}
    # Merge actual spending
    spent_rows = c.execute("""
        SELECT category, ROUND(SUM(amount),2) AS spent
        FROM transactions WHERE type='expense' AND date LIKE ?
        GROUP BY category
    """, (f"{month}%",)).fetchall()
    c.close()
    for r in spent_rows:
        cat = r["category"]
        if cat in budgets:
            budgets[cat]["spent"] = r["spent"]
        # include unbudgeted categories
        else:
            budgets[cat] = {"category": cat, "amount": 0, "spent": r["spent"], "month": month}
    for b in budgets.values():
        b.setdefault("spent", 0)
    return jsonify(list(budgets.values()))

@app.route("/api/budgets", methods=["POST"])
def upsert_budget():
    d = request.get_json()
    month = d.get("month", date.today().strftime("%Y-%m"))
    c = db()
    c.execute("""
        INSERT INTO budgets(category,amount,month) VALUES(?,?,?)
        ON CONFLICT(category) DO UPDATE SET amount=excluded.amount, month=excluded.month
    """, (d["category"], float(d["amount"]), month))
    c.commit(); c.close()
    return jsonify({"ok": True})

# ── Goals ────────────────────────────────────────────────────────────────────

@app.route("/api/goals", methods=["GET"])
def get_goals():
    c = db()
    rows = [dict(r) for r in c.execute("SELECT * FROM goals ORDER BY created_at DESC").fetchall()]
    c.close()
    for g in rows:
        g["pct"] = round(g["saved"] / g["target"] * 100, 1) if g["target"] else 0
    return jsonify(rows)

@app.route("/api/goals", methods=["POST"])
def add_goal():
    d = request.get_json()
    c = db()
    cur = c.execute(
        "INSERT INTO goals(name,target,saved,deadline,icon,created_at) VALUES(?,?,?,?,?,?)",
        (d["name"], float(d["target"]), float(d.get("saved", 0)),
         d.get("deadline"), d.get("icon","🎯"), datetime.now().isoformat())
    )
    c.commit()
    row = dict(c.execute("SELECT * FROM goals WHERE id=?", (cur.lastrowid,)).fetchone())
    c.close()
    row["pct"] = round(row["saved"] / row["target"] * 100, 1)
    return jsonify(row), 201

@app.route("/api/goals/<int:gid>", methods=["PUT"])
def update_goal(gid):
    d = request.get_json()
    c = db()
    g = c.execute("SELECT * FROM goals WHERE id=?", (gid,)).fetchone()
    if not g:
        return jsonify({"error": "Not found"}), 404
    c.execute("UPDATE goals SET name=?,target=?,saved=?,deadline=?,icon=? WHERE id=?",
              (d.get("name", g["name"]), float(d.get("target", g["target"])),
               float(d.get("saved", g["saved"])), d.get("deadline", g["deadline"]),
               d.get("icon", g["icon"]), gid))
    c.commit()
    row = dict(c.execute("SELECT * FROM goals WHERE id=?", (gid,)).fetchone())
    c.close()
    row["pct"] = round(row["saved"] / row["target"] * 100, 1)
    return jsonify(row)

@app.route("/api/goals/<int:gid>", methods=["DELETE"])
def delete_goal(gid):
    c = db()
    c.execute("DELETE FROM goals WHERE id=?", (gid,))
    c.commit(); c.close()
    return jsonify({"ok": True})

# ── Export ───────────────────────────────────────────────────────────────────

@app.route("/api/export/csv")
def export_csv():
    from flask import Response
    month = request.args.get("month", "")
    c = db()
    q = "SELECT date,type,category,description,amount FROM transactions"
    params = []
    if month:
        q += " WHERE date LIKE ?"; params.append(f"{month}%")
    q += " ORDER BY date DESC"
    rows = c.execute(q, params).fetchall()
    c.close()

    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Date","Type","Category","Description","Amount"])
    for r in rows:
        w.writerow(list(r))
    return Response(buf.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": "attachment;filename=transactions.csv"})

# ── Entry point ──────────────────────────────────────────────────────────────

if __name__ == "__main__":
    init_db()
    # Keep this ASCII-only for Windows terminals with legacy encodings.
    print("Finance Dashboard API -> http://localhost:5000")
    # For local dev, keep debug on; for hosting platforms use PORT and bind 0.0.0.0.
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=True)
