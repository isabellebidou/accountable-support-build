import pytest
from fastapi.testclient import TestClient

from backend import db, main, seed


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("SUPPORT_DB", str(tmp_path / "test.db"))
    with TestClient(main.app) as c:
        yield c


@pytest.fixture()
def engine(tmp_path):
    e = db.make_engine(str(tmp_path / "seed.db"))
    seed.seed(e)
    return e
