# NIS-074: static container for OpenShift (SPEC 2.2, NFR-2).
#
# Serves the same files as GitHub Pages (index.html plus the relative
# css/, js/, data/ and vendor/ trees) from the Red Hat UBI 9 Apache image.
# The app is 100% client-side: no backend, no build step at runtime, no
# network calls other than same-origin static assets (NFR-1).
#
# Build (podman or docker), from the repository root:
#   podman build -f Containerfile -t nis2-maturity:latest .
# Run locally:
#   podman run --rm -p 8080:8080 nis2-maturity:latest
# Then open http://localhost:8080/
#
# OpenShift notes and a Deployment/Service/Route example live in
# docs/openshift.md. The image runs as non-root (UID 1001) and listens on
# port 8080, so it works under OpenShift's restricted SCC (arbitrary UID in
# the root group): files are group-owned by root with group readings equal
# to owner readings (chgrp 0 + chmod g=u).

FROM registry.access.redhat.com/ubi9/httpd-24:latest

LABEL org.opencontainers.image.title="NIS2 Maturity Survey" \
      org.opencontainers.image.description="100% client-side NIS2 maturity self-assessment and gap-mapper static app (no backend, no network calls at runtime)" \
      org.opencontainers.image.licenses="Apache-2.0" \
      io.k8s.description="Serves the NIS2 Maturity Survey static site (index.html, css/, js/, data/, vendor/) on port 8080 as non-root UID 1001."

# Copy only the static site (same set the Pages workflow stages into dist/).
# httpd-24 serves /var/www/html/ on port 8080 by default.
COPY index.html /var/www/html/index.html
COPY reference-architecture.html /var/www/html/reference-architecture.html
COPY risk-treatment.html /var/www/html/risk-treatment.html
COPY css/ /var/www/html/css/
COPY js/ /var/www/html/js/
COPY data/ /var/www/html/data/
COPY vendor/ /var/www/html/vendor/

# OpenShift runs containers with an arbitrary UID in the root (0) group, so
# the files must be readable by group 0 even when the runtime UID differs
# from the build-time UID. Fix ownership/permissions as root, then drop
# back to the image default non-root user (1001). Runtime stays non-root.
USER 0
RUN chown -R 1001:0 /var/www/html && chmod -R g=u /var/www/html
USER 1001

EXPOSE 8080

# Inherit the base image behaviour explicitly: run Apache in the foreground.
CMD ["run-httpd"]
