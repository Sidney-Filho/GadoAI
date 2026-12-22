# OpsAI — Natural-Language Analytics for Operational KPIs

Ask questions about your operations in plain language and get answers computed from the real database — no SQL, no dashboards to dig through.

> "What was the total cost of failed operations in the last 30 days?"
> "Which vendor has the highest average cost per operation?"
> "How many operations are still in progress per business unit?"

![OpsAI answering a question with a data table](docs/screenshot-answer.png)

## How it works

OpsAI uses a two-agent architecture built with LangChain and served through FastAPI:

```
Next.js chat UI
      │  POST /chat
      ▼
FastAPI ──► AIOrchestrator
               │
               ▼
          Chat Agent (tool calling)
          decides whether the question needs data
               │  query_database tool
               ▼
          SQL Agent (LangChain SQL toolkit)
          inspects the schema → writes SQL → executes → reads results
               │
               ▼
          PostgreSQL (Supabase)
```

1. **Chat Agent** receives the user's message. Using tool calling, it decides whether answering requires data.
2. If it does, it calls the `query_database` tool, which delegates to the **SQL Agent**.
3. The **SQL Agent** inspects the database schema, generates a SQL query, runs it and returns the result (bounded to 5 reasoning steps / 20 s).
4. The Chat Agent turns the raw result into a clear answer, using Markdown tables when useful.

Both agents run on `openai/gpt-oss-120b` via Groq, with low temperature (0 for SQL generation) for consistent, data-grounded answers. Model reasoning tags are stripped before the response is returned.

## Data model

A synthetic corporate-operations dataset (seeded with `backend/run_script.py`):

| Table | What it holds |
|---|---|
| `business_units` | Units by country and city |
| `assets` | Software, machines, vehicles, licenses and infrastructure, with status |
| `vendors` | Suppliers by category (cloud, hardware, software, consulting) |
| `processes` | Process types with expected duration and average cost |
| `operations` | Each operation's asset, vendor, process, date, actual cost and status — **where the KPIs live** |

The full schema is in [`backend/schema.sql`](backend/schema.sql).

## Tech stack

- **Backend:** Python 3.12, FastAPI, LangChain (SQL toolkit, tool calling), Groq
- **Database:** PostgreSQL on Supabase
- **Frontend:** Next.js 15, React 19, TypeScript, Tailwind CSS, react-markdown

## Running locally

### 1. Database

Create a Supabase project (or any PostgreSQL database) and run:

```bash
psql "$DATABASE_URL" -f backend/schema.sql
psql "$DATABASE_URL" -f backend/readonly_role.sql   # read-only user for the AI agent
```

### 2. Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

Create `backend/.env`:

```env
# Connection used by the SQL agent — use the read-only role
SUPABASE_DB_URI=postgresql+psycopg://opsai_readonly:<password>@<host>:5432/postgres
GROQ_API_KEY=<your Groq API key>

# Browser origins allowed to call the API (comma-separated).
# Defaults to http://localhost:3000; add your deployed frontend's URL.
ALLOWED_ORIGINS=http://localhost:3000

# Used only by the seed script
SUPABASE_URL=<your Supabase project URL>
SUPABASE_KEY=<your Supabase service key>
```

Seed the sample data and start the API:

```bash
python run_script.py
uvicorn app.main:app --reload --port 8000
```

Health check: `GET http://localhost:8000/health`

### 3. Frontend

```bash
npm install
npm run dev
```

The frontend calls the API at `http://localhost:8000` by default; set `NEXT_PUBLIC_API_URL` in `.env.local` to point it elsewhere.

Open http://localhost:3000 and start asking questions.

## Safety

The SQL agent executes queries that the model writes, so it connects through a **read-only database role** (`backend/readonly_role.sql`): it can `SELECT` from the business tables and nothing else. Even a malicious or mistaken prompt cannot modify or delete data.

## Roadmap

- [ ] Evaluation set: questions with known correct answers, to measure answer accuracy
- [ ] Unit tests for the orchestrator and API
- [ ] Docker Compose for one-command setup
- [ ] Conversation memory for follow-up questions
- [ ] Public demo deployment

## License

MIT
