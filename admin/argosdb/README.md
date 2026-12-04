# argosdb deployment runbook

Deploys the updated portal (`portal_userdb`) and BCODB (`bco_api`) as a second,
isolated instance at **https://biocomputeobject.org/argosdb/** on the prod VM,
next to the root portal, which stays untouched.

| | Root portal (unchanged) | argosdb |
|---|---|---|
| Client | `/` → `portal_userdb/client/build` | `/argosdb/` → `argos/portal_userdb/client/build` |
| BCODB API | `/api/` → `unix:/var/run/bco_api.sock` | `/argosdb/api/` → `unix:/run/argos-api/gunicorn.sock` |
| Portal API | `/users/` → `127.0.0.1:8080` | `/argosdb/users/` → `127.0.0.1:8081` |
| BCO IDs | `https://biocomputeobject.org/BCO_…` | `https://biocomputeobject.org/argosdb/BCO_…` |
| Databases | existing SQLite | new, empty SQLite |
| JWT issuer | `http://localhost:8080` | `http://127.0.0.1:8081` |

The two instances share a hostname, so they are kept apart in four ways: the BCODB
APIs trust only their own portal's token issuer, the clients namespace
`localStorage` keys by base path, the Django cookies get an `argos_` prefix and the
`/argosdb/` path, and nginx sends `/argosdb/` traffic only to argos (`location ^~`).

The only change to an existing file is one `include` line in
`/etc/nginx/conf.d/bco_api.conf`.

## Files here

| File | Installed as |
|---|---|
| `argosdb.nginx.conf` | `/etc/nginx/argosdb.d/argosdb.conf` |
| `argos-api.service`, `argos-userdb.service` | `/etc/systemd/system/` |
| `bco_api.secrets.template` | `/var/www/bcoeditor/argos/bco_api/.secrets` |
| `userdb.secrets.template` | `/var/www/bcoeditor/argos/portal_userdb/server/.secrets` |
| `client.env.template` | `/var/www/bcoeditor/argos/portal_userdb/client/.env` |
| `bootstrap_bco_api.py` | run once against the new BCODB database |

## Prerequisites

- The reviewed `bco_api` and `portal_userdb` changes are on a branch or tag you
  want to deploy (below: `$API_REF`, `$PORTAL_REF`).
- Facts about the prod VM (checked 2026-12-04): Rocky 8.10, SELinux enforcing
  (`httpd_can_network_connect` and `httpd_use_nfs` on), `/var/www/bcoeditor` is
  NFS (`nfs4`), owned by `bco_api_user:nginx` with setgid, `python3.9`, Node 18,
  `pg_config` and git are installed. The services run as `bco_api_user`.
- Google sign-in needs no console change (same origin). ORCID needs an
  `/argosdb` redirect URI registered before it can be enabled.

## 1. Check out and build (as `bco_api_user`)

```bash
sudo -iu bco_api_user
set -euo pipefail
A=/var/www/bcoeditor/argos
mkdir -p $A/static/api $A/static/users
git clone https://github.com/biocompute-objects/bco_api.git       $A/bco_api
git clone https://github.com/biocompute-objects/portal_userdb.git $A/portal_userdb
git -C $A/bco_api checkout "$API_REF"
git -C $A/portal_userdb checkout "$PORTAL_REF"
```

### BCODB API

```bash
cd $A/bco_api
python3.9 -m venv env
env/bin/pip install -U pip wheel          # Python 3.9's bundled pip can't build coreschema
env/bin/pip install -r requirements.txt
cp ../portal_userdb/admin/argosdb/bco_api.secrets.template .secrets && chmod 600 .secrets
vi .secrets                               # SECRET_KEY, ANON_KEY
env/bin/python manage.py migrate
env/bin/python manage.py shell < ../portal_userdb/admin/argosdb/bootstrap_bco_api.py
env/bin/python manage.py createsuperuser
env/bin/python manage.py collectstatic --noinput
```

### Portal server

```bash
cd $A/portal_userdb/server
python3.9 -m venv env
env/bin/pip install -U pip wheel
env/bin/pip install -r requirements.txt
cp ../admin/argosdb/userdb.secrets.template .secrets && chmod 600 .secrets
vi .secrets                               # SECRET_KEY, Google keys
env/bin/python manage.py migrate
env/bin/python manage.py createsuperuser
env/bin/python manage.py collectstatic --noinput
```

### Portal client

```bash
cd $A/portal_userdb/client
cp ../admin/argosdb/client.env.template .env
vi .env                                   # Google client ID, REACT_APP_BCOAPI_TOKEN = ANON_KEY
npm ci
PUBLIC_URL=/argosdb npm run build
grep -o 'src="/argosdb/static/js/main[^"]*"' build/index.html   # must print a match
exit
```

## 2. Start the services (sudo)

```bash
sudo cp /var/www/bcoeditor/argos/portal_userdb/admin/argosdb/argos-{api,userdb}.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now argos-api argos-userdb
systemctl status argos-api argos-userdb --no-pager

# Direct checks, bypassing nginx. Expect 200 and 302.
curl -s -o /dev/null -w '%{http_code}\n' --unix-socket /run/argos-api/gunicorn.sock \
     -H 'Host: biocomputeobject.org' http://localhost/api/docs/
curl -s -o /dev/null -w '%{http_code}\n' -H 'Host: biocomputeobject.org' \
     http://127.0.0.1:8081/users/admin/
```

## 3. Route /argosdb/ in nginx (sudo)

```bash
sudo cp -a /etc/nginx/conf.d/bco_api.conf /var/www/bcoeditor/db_backups/bco_api.conf.$(date +%F)
sudo mkdir -p /etc/nginx/argosdb.d
sudo cp /var/www/bcoeditor/argos/portal_userdb/admin/argosdb/argosdb.nginx.conf /etc/nginx/argosdb.d/argosdb.conf
# One include line in the HTTPS server block ("listen 443 ssl;" occurs once):
sudo sed -i '/listen 443 ssl;/a\    include /etc/nginx/argosdb.d/*.conf;' /etc/nginx/conf.d/bco_api.conf
sudo diff /var/www/bcoeditor/db_backups/bco_api.conf.$(date +%F) /etc/nginx/conf.d/bco_api.conf
sudo nginx -t && sudo systemctl reload nginx
```

## 4. Smoke test (from anywhere)

```bash
B=https://biocomputeobject.org
for p in / /argosdb/ /argosdb/builder /argosdb/api/docs/ /argosdb/users/admin/login/ /api/docs/; do
  printf '%-28s %s\n' "$p" "$(curl -s -o /dev/null -w '%{http_code}' $B$p)"
done   # all 200
curl -s $B/argosdb/ | grep -o '/argosdb/static/js/main[^"]*'     # argos build
curl -s $B/          | grep -o '"/static/js/main[^"]*'           # root build, unchanged
```

Then in a browser: register on `/argosdb/`, link the BCODB from the BCODB page,
create and publish a BCO, and open its `…/argosdb/BCO_000001/1.0` URL in a private
window. Also check that being logged in on `/argosdb/` doesn't log you out of `/`.

**If anything returns 502:** `journalctl -u argos-api -u argos-userdb -n 50`,
`/var/log/gunicorn/argos_*_error.log`, and for SELinux denials
`sudo ausearch -m avc -ts recent`.

## Rollback

```bash
sudo sed -i '\#include /etc/nginx/argosdb.d/\*.conf;#d' /etc/nginx/conf.d/bco_api.conf
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl disable --now argos-api argos-userdb
```

The root portal never depends on argos, so removing the include line is enough;
`/var/www/bcoeditor/argos/` can stay or be deleted.

## Notes

- **Backups:** the argos databases are new SQLite files under `argos/`. Add them to
  whatever copies the root databases into `db_backups/`. Use
  `sqlite3 db.sqlite3 ".backup '/path/backup.sqlite3'"`, which is safe while running.
- **SQLite on NFS:** both instances keep SQLite on the NFS share, where file
  locking is less reliable than on local disk. That's fine at current traffic.
- **Identifiers are permanent:** objects published on argos are cited as
  `https://biocomputeobject.org/argosdb/BCO_…`. If argos later replaces the root
  portal, keep the `/argosdb/` routes (or redirects) so those IDs keep resolving.
- **Updating argos:** `git pull` in both checkouts, repeat the `pip install`,
  `migrate` and `collectstatic` steps, rebuild the client if it changed, then
  `sudo systemctl restart argos-api argos-userdb`.
