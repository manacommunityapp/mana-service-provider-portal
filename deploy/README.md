# Deployment

The portal build workflow installs the private shared Mana packages using
the repository's GitHub token and produces the `portal-dist` artifact.
Grant this repository read access to each private package and publish the
shared package versions required by package.json before running it.

The current workflow uses pnpm without a frozen lockfile for the first
registry-backed install. Commit the generated standalone pnpm-lock.yaml after
the initial successful install and change CI to `--frozen-lockfile`.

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
