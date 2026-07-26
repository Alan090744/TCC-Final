from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from .models import User


class AuthenticationAPITests(APITestCase):
    def test_registration_returns_token_and_safe_user_data(self):
        response = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "ana@example.com",
                "password": "StrongPass!2026",
                "first_name": "Ana",
                "last_name": "Silva",
                "role": User.Role.STUDENT,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("token", response.data)
        self.assertEqual(response.data["user"]["email"], "ana@example.com")
        self.assertEqual(response.data["user"]["role"], User.Role.STUDENT)
        self.assertNotIn("password", response.data["user"])

        user = User.objects.get(email="ana@example.com")
        self.assertNotEqual(user.password, "StrongPass!2026")
        self.assertIn("$", user.password)
        self.assertTrue(user.check_password("StrongPass!2026"))

    def test_login_rejects_invalid_password(self):
        User.objects.create_user(email="ana@example.com", password="StrongPass!2026")

        response = self.client.post(
            "/api/v1/auth/login/",
            {"email": "ana@example.com", "password": "senha-invalida"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_login_rotates_token_and_logout_revokes_it(self):
        user = User.objects.create_user(email="ana@example.com", password="StrongPass!2026")

        first_login = self.client.post(
            "/api/v1/auth/login/",
            {"email": "ana@example.com", "password": "StrongPass!2026"},
            format="json",
        )
        second_login = self.client.post(
            "/api/v1/auth/login/",
            {"email": "ana@example.com", "password": "StrongPass!2026"},
            format="json",
        )
        first_token = first_login.data["token"]
        second_token = second_login.data["token"]

        self.assertNotEqual(first_token, second_token)
        self.assertFalse(Token.objects.filter(user=user, key=first_token).exists())
        self.assertTrue(Token.objects.filter(user=user, key=second_token).exists())

        logout = self.client.post(
            "/api/v1/auth/logout/",
            HTTP_AUTHORIZATION=f"Token {second_token}",
        )

        self.assertEqual(logout.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Token.objects.filter(user=user).exists())
