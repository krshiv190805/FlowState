import json
import hashlib
import secrets
from datetime import datetime, time, timedelta
from typing import Literal

from fastapi import FastAPI, HTTPException, Request, Response, Depends
from fastapi.responses import JSONResponse
from pymysql import MySQLError as Error
from pydantic import BaseModel, Field, StringConstraints, model_validator
from typing_extensions import Annotated

import db
import recommendation
import scheduler

app = FastAPI(docs_url=None, redoc_url=None)
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Resource = Literal["subjects", "classes", "clubs", "assignments"]


@app.exception_handler(Error)
async def unavailable(request, exc):
    return JSONResponse({"detail": "Database unavailable. Please try again."}, status_code=503)


class Subject(BaseModel):
    subject_name: Name


class Meeting(BaseModel):
    day_of_week: int = Field(ge=0, le=6)
    start_time: time
    end_time: time

    @model_validator(mode="after")
    def check_times(self):
        if self.start_time >= self.end_time:
            raise ValueError("End time must follow start time")
        return self


class Club(Meeting):
    club_name: Name


class Class(Meeting):
    subject_name: Name


class Assignment(BaseModel):
    title: Name
    deadline: datetime
    estimated_hours: int = Field(ge=1, le=40)
    priority: int = Field(ge=1, le=5)


class Preferences(BaseModel):
    sleep_hours: float = Field(ge=4, le=10)
    gym_hours: float = Field(ge=0, le=3)
    study_hours_per_day: float = Field(ge=1, le=10)
    preferred_study_time: Literal["Morning", "Afternoon", "Night"]


@app.middleware("http")
async def private_responses(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    return response


def guest_email(token):
    digest = hashlib.sha256(token.encode()).hexdigest()
    return f"{digest}@guest.invalid"


def current_guest(request: Request):
    token = request.cookies.get("flowstate_guest")
    if token:
        rows = db.execute_query("SELECT id FROM users WHERE email=%s", (guest_email(token),))
        if rows:
            return rows[0]["id"]
    raise HTTPException(401, "Reload to start a guest session.")


Guest = Annotated[int, Depends(current_guest)]


@app.post("/api/session")
def session(request: Request, response: Response):
    if request.headers.get("X-FlowState") != "guest":
        raise HTTPException(403)
    token = request.cookies.get("flowstate_guest")
    if token and db.execute_query("SELECT id FROM users WHERE email=%s", (guest_email(token),)):
        return {"ready": True}
    token = secrets.token_urlsafe(32)
    with db.get_conn() as conn, conn.cursor() as cursor:
        cursor.execute("INSERT INTO users (name,email) VALUES ('Guest',%s)", (guest_email(token),))
        cursor.execute(
            "INSERT INTO preferences (user_id,sleep_hours,gym_hours,study_hours_per_day,preferred_study_time) "
            "VALUES (%s,8,1,4,'Night')", (cursor.lastrowid,)
        )
        conn.commit()
    response.set_cookie("flowstate_guest", token, httponly=True, samesite="strict",
                        secure=request.url.hostname not in ("localhost", "127.0.0.1", "testserver"),
                        max_age=365 * 86400)
    return {"ready": True}


@app.get("/api/guest/state")
@db.with_connection
def state(uid: Guest):
    result = {}
    for table in ("subjects", "classes", "clubs", "assignments", "preferences"):
        order = " ORDER BY completed, deadline" if table == "assignments" else ""
        rows = db.execute_query(f"SELECT * FROM {table} WHERE user_id=%s{order}", (uid,))
        for row in rows:
            for key, value in row.items():
                if isinstance(value, timedelta):
                    row[key] = str(value)
        result[table] = rows
    latest = db.execute_query("SELECT schedule_json, productivity_score FROM generated_schedules WHERE user_id=%s ORDER BY created_at DESC, id DESC LIMIT 1", (uid,))
    result["schedule"] = {"grid": json.loads(latest[0]["schedule_json"]), "score": latest[0]["productivity_score"]} if latest else None
    return result


@app.get("/api/guest/profile")
def profile(uid: Guest):
    return recommendation.get_learning_profile(uid)


def insert(uid, table, model):
    values = model.model_dump(mode="json")
    columns = ", ".join(values)
    placeholders = ", ".join(["%s"] * len(values))
    db.execute_query(f"INSERT INTO {table} (user_id, {columns}) VALUES (%s, {placeholders})", (uid, *values.values()), commit=True)
    return {"saved": True}


@app.post("/api/guest/subjects")
def subject(uid: Guest, data: Subject):
    return insert(uid, "subjects", data)


@app.post("/api/guest/clubs")
def club(uid: Guest, data: Club):
    return insert(uid, "clubs", data)


@app.post("/api/guest/classes")
def college_class(uid: Guest, data: Class):
    return insert(uid, "classes", data)


@app.post("/api/guest/assignments")
def assignment(uid: Guest, data: Assignment):
    return insert(uid, "assignments", data)


@app.post("/api/guest/preferences")
def preferences(uid: Guest, data: Preferences):
    db.execute_query("INSERT INTO preferences (user_id,sleep_hours,gym_hours,study_hours_per_day,preferred_study_time) VALUES (%s,%s,%s,%s,%s) ON DUPLICATE KEY UPDATE sleep_hours=VALUES(sleep_hours), gym_hours=VALUES(gym_hours), study_hours_per_day=VALUES(study_hours_per_day), preferred_study_time=VALUES(preferred_study_time)", (uid, *data.model_dump().values()), commit=True)
    return {"saved": True}


@app.post("/api/guest/assignments/{item}/complete")
def complete(uid: Guest, item: int):
    db.execute_query("UPDATE assignments SET completed=TRUE WHERE id=%s AND user_id=%s", (item, uid), commit=True)
    return {"saved": True}


@app.delete("/api/guest/{resource}/{item}")
def remove(uid: Guest, resource: Resource, item: int):
    db.execute_query(f"DELETE FROM {resource} WHERE id=%s AND user_id=%s", (item, uid), commit=True)
    return {"deleted": True}


@app.post("/api/guest/schedule")
@db.with_connection
def schedule(uid: Guest):
    result, message = scheduler.generate_schedule(uid)
    if not result:
        raise HTTPException(422, message)
    return result
