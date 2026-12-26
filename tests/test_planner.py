from fastapi.testclient import TestClient
from api.index import app
import db

client = TestClient(app)


def test_planner_round_trip():
    db.init_db()
    db.seed_db()
    root = "/api/guest"
    assert client.get("/api/users").status_code == 404
    assert client.get("/api/1/state").status_code == 404
    assert client.get(root + "/state").status_code == 401
    headers = {"X-FlowState": "guest"}
    assert client.post("/api/session", headers=headers).is_success
    response = client.post(root + "/assignments", json={
        "title": "Practice problems", "deadline": "2030-01-05T15:00",
        "estimated_hours": 2, "priority": 3,
    })
    assert response.is_success, response.text
    assignments = client.get(root + "/state").json()["assignments"]
    item = next(a for a in assignments if a["title"] == "Practice problems")
    other = TestClient(app)
    assert other.post("/api/session", headers=headers).is_success
    assert other.get(root + "/state").json()["assignments"] == []
    other.delete(root + f"/assignments/{item['id']}")
    assert client.post("/api/session", headers=headers).is_success
    assert client.get(root + "/state").json()["assignments"] == assignments
    assert client.post(root + f"/assignments/{item['id']}/complete").is_success
    assert client.get(root + "/profile").is_success
    generated = client.post(root + "/schedule")
    assert generated.is_success, generated.text
    grid = generated.json()["grid"]
    assert len(grid) == 7 and all(len(day) == 24 for day in grid)
    assert client.get(root + "/state").json()["schedule"]["grid"] == grid
    assert client.delete(root + f"/assignments/{item['id']}").is_success
