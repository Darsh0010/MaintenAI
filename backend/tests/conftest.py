import os
import tempfile
from pathlib import Path

TEST_DIR = tempfile.TemporaryDirectory(prefix="maintenai-tests-")
os.environ["DATABASE_URL"] = "sqlite:///" + str(Path(TEST_DIR.name) / "test.db")
os.environ["SECRET_KEY"] = "test-secret-isolated-environment-123456789"
import pytest
from fastapi.testclient import TestClient
from backend.app.main import app, requests
from backend.app.core.database import Base, engine


@pytest.fixture
def client():
    requests.clear()
    with TestClient(app) as client:
        yield client
    with engine.begin() as connection:
        for table in reversed(Base.metadata.sorted_tables):
            connection.execute(table.delete())


@pytest.fixture
def logged(client):
    response = client.post(
        "/api/auth/register",
        json={
            "email": "engineer@example.com",
            "password": "test-password-123",
            "name": "Engineer",
        },
    )
    assert response.status_code == 201, response.text
    return client


@pytest.fixture
def machine(logged):
    response = logged.post(
        "/api/machines",
        json={"name": "Test CNC", "machine_type": "cnc", "location": "Lab"},
    )
    assert response.status_code == 201
    return response.json()


@pytest.fixture
def reading(machine):
    return dict(
        machine_id=machine["id"],
        quality="M",
        air_temperature=300,
        process_temperature=310,
        rotational_speed=1500,
        torque=40,
        tool_wear=100,
    )
