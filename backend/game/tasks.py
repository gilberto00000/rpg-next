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


@shared_task(autoretry_for=(OSError,), retry_backoff=True, max_retries=3)
def send_confirmation(user_id, nonce):
    from django.conf import settings
    from django.core import signing
    from django.core.mail import send_mail
    from django.utils.html import format_html

    user = User.objects.filter(pk=user_id, is_active=True).first()
    if not user or user.profile.confirmed or user.profile.confirmation != nonce:
        return
    token = signing.dumps([user_id, nonce, user.email], salt="email-confirmation")
    url = f"{settings.PUBLIC_URL}/confirm-email#token={token}"
    text = "Confirme seu e-mail para acessar o RPG Manager. O link vale por uma hora. Se você não iniciou este cadastro, ignore esta mensagem."
    html = format_html(
        '<div style="max-width:520px;margin:auto;padding:24px;background:#15203d;color:white;font:16px/1.6 sans-serif"><h2>RPG Manager</h2><p>{}</p><a style="display:inline-block;padding:12px;background:white;color:#15203d" href="{}">Confirmar e-mail</a></div>',
        text,
        url,
    )
    send_mail(
        "Confirme seu e-mail no RPG Manager",
        f"{text}\n\n{url}",
        None,
        [user.email],
        html_message=html,
    )


@shared_task(autoretry_for=(OSError,), retry_backoff=True, max_retries=3)
def security_alert(user_id):
    from django.core.mail import send_mail

    user = User.objects.get(pk=user_id)
    send_mail(
        "Código de recuperação utilizado",
        "Um código de recuperação foi utilizado no RPG Manager. Se você não reconhece este acesso, altere a senha e revise as sessões.",
        None,
        [user.email],
    )


@shared_task
def backup_database():
    import logging
    import os

    from django.core.mail import send_mail

    from .backup import mongo, vault, write_backup

    logger = logging.getLogger("django.backups")
    source = mongo()
    try:
        filename = write_backup(source)
        keep = max(1, int(os.getenv("BACKUP_KEEP", "7")))
        for path in sorted(vault().glob("*.quest"), reverse=True)[keep:]:
            if path.name != filename:
                path.unlink()
        logger.info("Backup concluído %s", filename)
        return filename
    except Exception:
        logger.exception("Falha de backup")
        if os.getenv("BACKUP_ALERT_EMAIL"):
            send_mail(
                "Falha de backup RPG Manager",
                "Confira os registros do worker.",
                None,
                [os.environ["BACKUP_ALERT_EMAIL"]],
                fail_silently=True,
            )
        raise
    finally:
        source.client.close()
