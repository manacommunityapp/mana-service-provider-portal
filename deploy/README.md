# Deployment

The portal build workflow installs the private shared Mana packages using
the repository's GitHub token and produces the `portal-dist` artifact.
Grant this repository read access to each private package and publish the
shared package versions required by package.json before running it.

The workflow uses the committed standalone pnpm-lock.yaml with
`--frozen-lockfile`. The deployment artifact also contains that lockfile
for release traceability.

Deploy the contents of `dist/` to the static document root
`/usr/share/nginx/html`. Supply the backend origin as
`MANA_API_UPSTREAM`, for example `http://mana-api:8080` in an internal network.
Render the configuration with only that variable substituted:

```sh
envsubst '${MANA_API_UPSTREAM}' < deploy/nginx.conf.template > /etc/nginx/conf.d/default.conf
nginx -t
```

Connect the trusted environment's TLS reverse proxy to port 8080. It must
overwrite forwarded headers and restrict direct access to this server. The
template preserves the original request paths for the shared API and WebSocket
service and supports direct navigation to SPA routes. Configure the backend's
cookie, CSRF, trusted proxy and allowed origin settings for the portal host
before making the deployment available to users.

The same CI workflow also builds and smoke-tests an independent Nginx container
from the verified static files. It checks SPA deep links, missing asset
responses, API and WebSocket path routing, and fails startup when the API
origin is absent. Download the private `portal-image` artifact and load it on
the selected deployment host:

```sh
gzip -dc portal-image.tar.gz | docker load
docker run --rm -p 127.0.0.1:8080:8080 \
  -e MANA_API_UPSTREAM=http://mana-api:8080 \
  mana-service-provider-portal:<commit-sha>
```

Use the image tag printed by `docker load` and a runtime network where the
configured API origin is reachable. Each portal must have its own deployment
instance and TLS host. Production DNS, TLS, API and gateway configuration
remain environment-specific.
