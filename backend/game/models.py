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
    version = models.PositiveBigIntegerField(default=0)
    deleted = models.BooleanField(default=False)
    history = HistoricalRecords(history_id_field=ObjectIdField(default=ObjectId))

    class Meta:
        indexes=[models.Index(fields=["table","kind","deleted","-created"]),models.Index(fields=["owner","kind","deleted","-updated"])]
        permissions = [("publish_system", "Publicar sistema global")]

    def _do_update(self,base_qs,*args,**kwargs):
        # Compare and swap in the same MongoDB update while preserving history signals.
        if hasattr(self,"_expected"):
            base_qs=base_qs.filter(version=self._expected)
        return super()._do_update(base_qs,*args,**kwargs)

    def export(self):
        return dict(
            self.data,
            id=str(self.uid), version=self.version,
            created_by_id=str(self.owner_id),
            created_date=self.created.isoformat(),
            updated_date=self.updated.isoformat(),
        )


class Profile(models.Model):
    confirmed = models.BooleanField(default=True)
    confirmation = models.CharField(max_length=64,blank=True,default="")
    recovery = models.JSONField(default=list)
    recovery_version = models.PositiveIntegerField(default=0)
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
        Profile.objects.create(user=instance, confirmed=not getattr(instance, "_pending_confirmation", False))
        onboard.delay(str(instance.pk))

from .world_models import World  # noqa: E402,F401

from .security_models import DeviceSession, SecurityEvent, LinkedAccount, ManagedFile  # noqa: F401

class Message(models.Model):
    uid=models.UUIDField(unique=True,default=uuid.uuid4)
    nonce=models.CharField(max_length=128,unique=True)
    table=models.CharField(max_length=36)
    channel=models.CharField(max_length=60)
    audience=models.JSONField(default=list)
    sender=models.CharField(max_length=30)
    author=models.CharField(max_length=160)
    body=models.CharField(max_length=3000)
    kind=models.CharField(max_length=24,default='text')
    reply=models.CharField(max_length=36,blank=True)
    pinned=models.BooleanField(default=False)
    deleted=models.BooleanField(default=False)
    created=models.DateTimeField(auto_now_add=True)
    updated=models.DateTimeField(auto_now=True)
    class Meta:
        indexes=[models.Index(fields=['table','channel','deleted','-created']),models.Index(fields=['table','-created'])]

class Notice(models.Model):
    uid=models.UUIDField(unique=True,default=uuid.uuid4)
    recipient=models.CharField(max_length=30)
    table=models.CharField(max_length=36,blank=True)
    category=models.CharField(max_length=35)
    label=models.CharField(max_length=200)
    link=models.CharField(max_length=180)
    read=models.BooleanField(default=False)
    created=models.DateTimeField(auto_now_add=True)
    class Meta:
        indexes=[models.Index(fields=['recipient','read','-created'])]

class Preferences(models.Model):
    user=models.OneToOneField(User,on_delete=models.CASCADE)
    muted=models.JSONField(default=list)

class Snapshot(models.Model):
    uid=models.UUIDField(unique=True,default=uuid.uuid4)
    table=models.CharField(max_length=36,db_index=True)
    author=models.CharField(max_length=30)
    name=models.CharField(max_length=120)
    description=models.TextField(blank=True)
    created=models.DateTimeField(auto_now_add=True)
    archived=models.BooleanField(default=False)
    payload=models.JSONField()
    digest=models.CharField(max_length=64)
