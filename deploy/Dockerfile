FROM nginx:1.28-alpine
COPY dist/ /usr/share/nginx/html/
COPY deploy/nginx.conf.template /etc/mana/nginx.conf.template
COPY deploy/portal-entrypoint.sh /usr/local/bin/mana-portal-entrypoint
RUN chmod 0755 /usr/local/bin/mana-portal-entrypoint
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -q --spider http://127.0.0.1:8080/version.json || exit 1
ENTRYPOINT ["/usr/local/bin/mana-portal-entrypoint"]
