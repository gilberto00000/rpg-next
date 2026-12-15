from django.db import models


class World(models.Model):
    """Small bounded world state. One atomic revision per campaign."""

    table = models.CharField(max_length=36, unique=True)
    revision = models.PositiveIntegerField(default=0)
    state = models.JSONField(default=dict)
    updated = models.DateTimeField(auto_now=True)
