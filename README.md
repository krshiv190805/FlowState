# ⏱️ FlowState - Intelligent Academic Scheduling & Productivity Platform


FlowState is a full-stack academic scheduling and productivity web application designed to help students optimize their weekly routines. By balancing class timetables, club commitments, study targets, sleep goals, and assignment deadlines, FlowState generates conflict-free schedules and provides machine learning-driven study profile insights.

---

## 📸 Application Showcases

### 1. Dashboard (Schedule Inputs)
Configure your core weekly constraints by adding academic subjects, extracurricular clubs, and specific class times.
![Dashboard](assets/dashboard.png)

---

### 2. Assignments Management
Add your course assignments, prioritize them, set estimated completion times, and track them dynamically.
![Assignments](assets/assignments.png)

---

### 3. Preferences & AI Learner Profile
Establish daily goals for sleep, exercise, and study targets. Our integrated K-Means clustering algorithm analyzes your scheduling patterns to assign you an AI-driven learning profile.
![Preferences](assets/preferences.png)

---

### 4. Schedule Generation
Generate conflict-free weekly timetables automatically with one click. Real-time feedback flags any warnings or scheduling constraint violations.
![Schedule Generation](assets/schedule_generation.png)

---

### 5. Analytics & Insights
Monitor your progress through detailed Plotly charts showing time distribution, daily activity breakdowns, estimated study load, and assignment status.
![Analytics](assets/analytics.png)

---

## Running FlowState

The Vercel app uses React, JavaScript, Vite, Plotly.js, FastAPI and Railway MySQL. Python runs the existing scheduler and NumPy clustering and exported scikit-learn prediction trees. The screenshots above show the original Streamlit interface.

Use Python 3.12 and Node.js 22. Set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` in a local `.env` or the Vercel project environment. For Vercel, use Railway’s public database endpoint. The frontend accesses MySQL through the API.

Install dependencies with `pip install -r requirements.txt uvicorn` and `npm install`. For a new, empty local database, run `python -c "import db; db.init_db(); db.seed_db()"`. Start the API with `uvicorn api.index:app` and the frontend with `npm run dev`. Existing FlowState databases use the same schema.

Run `npm run lint` and `npm run build` for the frontend. The Planner checks GitHub Actions workflow runs API and Chromium tests against a disposable MySQL database.
