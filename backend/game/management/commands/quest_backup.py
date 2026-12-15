from django.core.management.base import BaseCommand, CommandError
from game.backup import read_backup, vault, mongo
from game.tasks import backup_database


class Command(BaseCommand):
    help = "Cria e valida backup ou restaura em banco isolado."

    def add_arguments(self, parser):
        parser.add_argument("--archive")
        parser.add_argument("--restore")

    def handle(self, *args, **options):
        archive = options["archive"]
        if not archive:
            if options["restore"]:
                raise CommandError("Informe --archive")
            return backup_database.run()
        path = vault() / archive
        if path.resolve().parent != vault().resolve():
            raise CommandError("Arquivo inválido")
        manifest = read_backup(path)
        if options["restore"]:
            source = mongo()
            try:
                if options["restore"] == source.name:
                    raise CommandError("Banco ativo protegido")
                read_backup(path, source.client[options["restore"]])
            finally:
                source.client.close()
        return f"Verificado. {len(manifest['collections'])} coleções."
