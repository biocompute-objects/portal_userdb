# Seed an empty BCODB (bco_api) database with what it needs to run.
# Safe to re-run. From the bco_api checkout, after `manage.py migrate`:
#
#     env/bin/python manage.py shell < /path/to/bootstrap_bco_api.py
#
# Creates:
#   - AnonymousUser, whose API token is settings.ANON_KEY (used for public reads;
#     the portal client is built with the same value as REACT_APP_BCOAPI_TOKEN)
#   - the public "BCO" prefix, owned by AnonymousUser
# Superusers are created separately with `manage.py createsuperuser`.

from django.conf import settings
from django.contrib.auth.models import User
from rest_framework.authtoken.models import Token

from prefix.models import Prefix

anon, created = User.objects.get_or_create(username="AnonymousUser")
if created:
    anon.set_unusable_password()
    anon.save()
print(f"AnonymousUser: {'created' if created else 'exists'}")

existing = Token.objects.filter(user=anon).first()
if existing is None:
    Token.objects.create(user=anon, key=settings.ANON_KEY)
    print("AnonymousUser token: created from ANON_KEY")
elif existing.key != settings.ANON_KEY:
    existing.delete()
    Token.objects.create(user=anon, key=settings.ANON_KEY)
    print("AnonymousUser token: replaced to match ANON_KEY")
else:
    print("AnonymousUser token: matches ANON_KEY")

prefix, created = Prefix.objects.get_or_create(
    prefix="BCO",
    defaults={
        "owner": anon,
        "public": True,
        "description": "Default prefix for all BioCompute Objects",
    },
)
print(f"BCO prefix: {'created' if created else 'exists'} (public={prefix.public})")
