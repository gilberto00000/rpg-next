from uuid import uuid4

from django.contrib.auth.models import User
from django.db import models


class DeviceSession(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    sid = models.UUIDField(default=uuid4, unique=True)
    version = models.PositiveIntegerField()
    browser = models.CharField(max_length=250)
    created = models.DateTimeField(auto_now_add=True)
    active_at = models.DateTimeField(auto_now_add=True)
    expires = models.DateTimeField(db_index=True)
    revoked = models.BooleanField(default=False)


class SecurityEvent(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    action = models.CharField(max_length=120)
    created = models.DateTimeField(auto_now_add=True, db_index=True)


class LinkedAccount(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    provider = models.CharField(max_length=16)
    subject = models.CharField(max_length=150, unique=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "provider"], name="user_provider")
        ]


class ManagedFile(models.Model):
    uid = models.UUIDField(unique=True, default=uuid4)
    user = models.ForeignKey(User, on_delete=models.PROTECT)
    name = models.CharField(max_length=160, unique=True)
    size = models.PositiveIntegerField()
    private = models.BooleanField(default=True)
    created = models.DateTimeField(auto_now_add=True, db_index=True)
