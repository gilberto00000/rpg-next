import uuid

from bson import ObjectId
from django.contrib.auth.models import User
from django.db import models
from django_mongodb_backend.fields import ObjectIdField
from simple_history.models import HistoricalRecords


class Record(models.Model):
    id = ObjectIdField(primary_key=True, default=ObjectId, editable=False)
    uid = models.UUIDField(default=uuid.uuid4, unique=True)
    kind = models.CharField(max_length=32, db_index=True)
    owner = models.ForeignKey(User, on_delete=models.PROTECT)
    table = models.CharField(max_length=36, blank=True, db_index=True)
    data = models.JSONField(default=dict)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    deleted = models.BooleanField(default=False)
    history = HistoricalRecords(history_id_field=ObjectIdField(default=ObjectId))

    class Meta:
        permissions = [("publish_system", "Publicar sistema global")]

    def export(self):
        return dict(
            self.data,
            id=str(self.uid),
            created_by_id=str(self.owner_id),
            created_date=self.created.isoformat(),
            updated_date=self.updated.isoformat(),
        )


class Profile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    avatar_url = models.TextField(blank=True)
    bio = models.TextField(blank=True)
    session_version = models.PositiveIntegerField(default=0)
    mfa_secret = models.TextField(blank=True, default="")
    last_step = models.BigIntegerField(default=0)


from django.db.models.signals import post_save
from django.dispatch import receiver

from .tasks import onboard


@receiver(post_save, sender=User)
def create_profile(sender, instance, created, **kwargs):
    if created:
        Profile.objects.create(user=instance)
        onboard.delay(str(instance.pk))
