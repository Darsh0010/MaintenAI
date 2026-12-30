import csv, io
from datetime import date
import pytest
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.core.database import SessionLocal
from backend.app.models.entities import User


def test_authentication_and_cookie(client):
    assert client.get("/api/machines").status_code == 401
    r = client.post(
        "/api/auth/register",
        json={"email": "a@example.com", "password": "correct-password", "name": "A"},
    )
    assert r.status_code == 201
    assert "httponly" in r.headers["set-cookie"].lower()
    with SessionLocal() as db:
        u = db.get(User, r.json()["id"])
        assert u.password_hash.startswith("$argon2")
        assert u.password_hash != "correct-password"
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401
    assert (
        client.post(
            "/api/auth/login",
            json={"email": "a@example.com", "password": "wrong-password"},
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/auth/login",
            json={"email": "a@example.com", "password": "correct-password"},
        ).status_code
        == 200
    )


def test_demo_creates_isolated_workspaces(client):
    a = client.post("/api/auth/demo")
    first = client.get("/api/machines").json()
    assert a.status_code == 200 and len(first) == 3
    b = client.post("/api/auth/demo")
    assert a.json()["id"] != b.json()["id"]
    assert client.get(f"/api/machines/{first[0]['id']}").status_code == 404


def test_machine_crud_and_persistence(logged, machine):
    mid = machine["id"]
    assert logged.get(f"/api/machines/{mid}").json()["name"] == "Test CNC"
    assert (
        logged.put(
            f"/api/machines/{mid}",
            json={"name": "Updated", "machine_type": "cnc", "location": "B"},
        ).status_code
        == 200
    )
    with TestClient(app) as restarted:
        restarted.cookies.update(logged.cookies)
        assert restarted.get(f"/api/machines/{mid}").json()["name"] == "Updated"
    assert logged.delete(f"/api/machines/{mid}").status_code == 200
    assert logged.get("/api/machines").json() == []


def test_predictions_and_history(logged, reading):
    r = logged.post("/api/predictions", json=reading)
    assert r.status_code == 200, r.text
    result = r.json()
    assert 0 <= result["failure_probability"] <= 1
    assert result["model_version"].startswith("ai4i-")
    assert len(result["failure_modes"]) == 4
    assert len(logged.get("/api/predictions").json()) == 1
    assert logged.get("/api/dashboard").json()["total"] == 1


@pytest.mark.parametrize(
    "patch",
    [
        {"quality": "Z"},
        {"torque": -2},
        {"air_temperature": 200},
        {"tool_wear": 999},
        {"process_temperature": 299},
        {"UID": 123},
        {"Machine failure": 1},
    ],
)
def test_invalid_inputs(logged, reading, patch):
    r = logged.post("/api/predictions", json={**reading, **patch})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == 422


def test_unsupported_machine(logged):
    m = logged.post(
        "/api/machines", json={"name": "Pump", "machine_type": "pump"}
    ).json()
    r = logged.post(
        "/api/predictions",
        json=dict(
            machine_id=m["id"],
            quality="L",
            air_temperature=300,
            process_temperature=310,
            rotational_speed=1500,
            torque=40,
            tool_wear=100,
        ),
    )
    assert r.status_code == 422


def test_batch_csv_and_exports(logged, reading):
    out = io.StringIO()
    w = csv.DictWriter(out, fieldnames=list(reading))
    w.writeheader()
    w.writerow(reading)
    r = logged.post(
        "/api/predictions/batch",
        files={"file": ("test.csv", out.getvalue(), "text/csv")},
    )
    assert r.status_code == 200, r.text
    assert len(r.json()) == 1
    assert (
        logged.post(
            "/api/predictions/batch",
            files={"file": ("bad.csv", "machine_id,quality\n1,Z", "text/csv")},
        ).status_code
        == 422
    )
    for kind in ["health", "predictions", "maintenance", "models", "datasets"]:
        for fmt in ["csv", "pdf"]:
            r = logged.get(f"/api/reports/{kind}?format={fmt}")
            assert r.status_code == 200, r.text[:100]
            if fmt == "pdf":
                assert r.content.startswith(b"%PDF")


def test_maintenance_notifications_settings(logged, machine):
    r = logged.post(
        "/api/maintenance",
        json={
            "machine_id": machine["id"],
            "title": "Inspect coolant",
            "due_date": "2020-01-01",
            "priority": "high",
        },
    )
    assert r.status_code == 201
    assert logged.get("/api/maintenance").json()[0]["overdue"] is True
    notes = logged.get("/api/notifications").json()
    assert notes
    assert logged.patch(f"/api/notifications/{notes[0]['id']}").json()["read"] is True
    assert (
        logged.patch(
            f"/api/maintenance/{r.json()['id']}", json={"status": "completed"}
        ).json()["status"]
        == "completed"
    )
    pref = {
        "name": "Updated",
        "theme": "light",
        "notifications": False,
        "simulation_interval": 3,
        "alert_threshold": 0.6,
        "anomaly_threshold": -0.1,
    }
    assert logged.put("/api/settings", json=pref).status_code == 200
    assert logged.get("/api/auth/me").json()["preferences"]["theme"] == "light"


def test_origin_protection(logged):
    assert (
        logged.post(
            "/api/machines",
            headers={"Origin": "https://untrusted.example"},
            json={"name": "No"},
        ).status_code
        == 403
    )


def test_dataset_validation(logged):
    d = logged.get("/api/datasets").json()
    assert d["records"] == 10000 and d["missing"] == 0 and d["synthetic"]
    assert logged.get("/api/datasets/export").status_code == 200
    assert (
        logged.post(
            "/api/datasets/import",
            files={"file": ("invalid.csv", "a,b\n1,2", "text/csv")},
        ).status_code
        == 422
    )


def test_shap(logged, reading):
    r = logged.post("/api/predictions", json=reading).json()
    e = logged.get(f"/api/explanations/{r['id']}")
    assert e.status_code == 200, e.text
    d = e.json()
    assert len(d["features"]) == len(d["contributions"])
    assert "base classifier" in d["output"]


def test_websocket_simulation(logged, machine):
    with logged.websocket_connect(
        f"/api/ws/monitoring/{machine['id']}?interval=1",
        headers={"Origin": "http://localhost:5173"},
    ) as ws:
        d = ws.receive_json()
        assert d["simulated"] is True
        assert "failure_probability" in d["result"]
    details = logged.get(f"/api/machines/{machine['id']}").json()
    assert details["readings"][0]["simulated"] is True


def test_rul_does_not_fabricate(logged):
    info = logged.get("/api/rul").json()
    if not info["available"]:
        r = logged.post(
            "/api/rul", json={"cycle": 10, "settings": [0, 0, 100], "sensors": [1] * 21}
        )
        assert r.status_code == 503
    else:
        assert info["test_mae"] >= 0 and info["engine_count"] > 0


def test_authenticated_reads_do_not_consume_login_limit(logged):
    for _ in range(35):
        assert logged.get("/api/auth/me").status_code == 200
    assert logged.post("/api/auth/demo").status_code == 200


def test_rul_inference_and_history(logged):
    info = logged.get("/api/rul").json()
    if not info["available"]:
        pytest.skip("FD001 model not trained")

    response = logged.get("/api/rul/example")

    if (
        response.status_code == 404
                and response.json().get("error", {}).get("message") == "FD001 test dataset unavailable"
    ):
        pytest.skip("FD001 test dataset unavailable")

    assert response.status_code == 200, response.text
    sample = response.json()
    sample.pop("source")
    r = logged.post("/api/rul", json=sample)
    assert r.status_code == 200, r.text
    assert r.json()["remaining_cycles"] >= 0
    assert len(logged.get("/api/rul/history").json()) == 1
