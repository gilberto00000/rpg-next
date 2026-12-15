from celery import shared_task
from django.contrib.auth.models import Group, Permission, User


@shared_task(autoretry_for=(User.DoesNotExist,), retry_backoff=True)
def onboard(user_id):
    group, _ = Group.objects.get_or_create(name="Jogadores")
    group.permissions.add(
        *Permission.objects.filter(
            content_type__app_label="game",
            codename__in=[
                "view_record",
                "add_record",
                "change_record",
                "delete_record",
            ],
        )
    )
    User.objects.get(pk=user_id).groups.add(group)


@shared_task(autoretry_for=(OSError,), retry_backoff=True, max_retries=3)
def send_reset(email):
    from django.conf import settings
    from django.contrib.auth.tokens import default_token_generator
    from django.core.mail import send_mail

    user = User.objects.filter(username=email, is_active=True).first()
    if user and user.email == email:
        token = default_token_generator.make_token(user)
        url = f"{settings.PUBLIC_URL}/reset-password#uid={user.pk}&token={token}"
        send_mail(
            "Redefinir senha do RPG Manager",
            f"Escolha sua senha em até 30 minutos.\n\n{url}\n\nSe não solicitou a troca, ignore esta mensagem.",
            None,
            [user.email],
        )
