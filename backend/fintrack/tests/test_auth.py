"""Tests for sign-up, sign-in and sign-out."""
import pytest
from rest_framework.test import APIClient

ACCOUNT = {"username": "newuser", "password": "a-long-passphrase"}


@pytest.mark.django_db
class TestAuth:
    def test_token_works_until_sign_out(self):
        client = APIClient()
        assert client.get("/api/portfolios/").status_code == 401

        registered = client.post("/api/auth/register/", ACCOUNT, format="json")
        assert registered.status_code == 201
        token = client.post("/api/auth/login/", ACCOUNT, format="json").data["token"]
        assert token == registered.data["token"]

        client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        assert client.get("/api/portfolios/").status_code == 200
        assert client.post("/api/auth/logout/").status_code == 200
        assert client.get("/api/portfolios/").status_code == 401

    def test_username_can_be_taken_once(self):
        client = APIClient()
        client.post("/api/auth/register/", ACCOUNT, format="json")
        assert client.post("/api/auth/register/", ACCOUNT, format="json").status_code == 400
