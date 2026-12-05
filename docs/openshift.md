# OpenShift deploy notes (NIS-074)

Static container for the NIS2 Maturity Survey (SPEC 2.2, NFR-2). The app is
100% client-side — `index.html` plus the relative `css/`, `js/`, `data/`
and `vendor/` trees — served by the Red Hat `ubi9/httpd-24` image. No
backend, no environment variables, no redirects or rewrites are required.

## 1. Build the image

From the repository root:

```sh
podman build -f Containerfile -t nis2-maturity:latest .
```

(`docker build -f Containerfile -t nis2-maturity:latest .` works the same.)

## 2. Run it locally (non-root, port 8080)

```sh
podman run --rm -p 8080:8080 nis2-maturity:latest
```

Then open `http://localhost:8080/`. The container runs as the image
default non-root user (UID 1001) and Apache listens on port 8080 (a
non-privileged port, so no root is needed). Verify:

```sh
podman run --rm nis2-maturity:latest id -u   # prints 1001, never 0
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8080/
```

## 3. Why it works on OpenShift (restricted SCC)

OpenShift runs pods with an arbitrary UID in the root (0) group. The
Containerfile handles this in the standard way:

- Files are copied to `/var/www/html/` (the `httpd-24` document root).
- As `USER 0` at build time it runs
  `chown -R 1001:0 /var/www/html && chmod -R g=u /var/www/html`, so group
  permissions mirror owner permissions.
- It ends with `USER 1001` and `EXPOSE 8080`, so the runtime user is
  non-root and nothing binds a privileged port.

No `SecurityContextConstraints` change, no `anyuid` and no root are needed.

## 4. Deploy example (Deployment + Service + Route)

Apply with `oc apply -f nis2-maturity.yaml`, or paste the three objects
below. Replace `image:` with your registry reference (for example an
ImageStreamTag or an external registry push).

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: nis2-maturity
  labels:
    app: nis2-maturity
spec:
  replicas: 1
  selector:
    matchLabels:
      app: nis2-maturity
  template:
    metadata:
      labels:
        app: nis2-maturity
    spec:
      containers:
        - name: web
          # Use the image you built and pushed, e.g.
          # image: image-registry.openshift-image-registry.svc:5000/myproject/nis2-maturity:latest
          image: nis2-maturity:latest
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 8080
              name: http
              protocol: TCP
          resources:
            requests:
              cpu: 50m
              memory: 64Mi
            limits:
              cpu: 500m
              memory: 256Mi
          securityContext:
            allowPrivilegeEscalation: false
            runAsNonRoot: true
            capabilities:
              drop: ["ALL"]
            seccompProfile:
              type: RuntimeDefault
---
apiVersion: v1
kind: Service
metadata:
  name: nis2-maturity
  labels:
    app: nis2-maturity
spec:
  selector:
    app: nis2-maturity
  ports:
    - name: http
      port: 8080
      targetPort: 8080
      protocol: TCP
  type: ClusterIP
---
apiVersion: route.openshift.io/v1
kind: Route
metadata:
  name: nis2-maturity
  labels:
    app: nis2-maturity
spec:
  to:
    kind: Service
    name: nis2-maturity
  port:
    targetPort: http
  tls:
    termination: edge
    insecureEdgeTerminationPolicy: Redirect
```

Notes:

- The `Route` exposes the `Service` (`targetPort: http` → container port
  8080) with edge TLS and HTTP→HTTPS redirect. The app itself needs no
  TLS configuration: termination happens at the router, and all asset
  paths are relative (SPEC 2.5), so the app works under the route hostname
  with no base-path setting.
- Alternative without YAML: `oc new-app --name nis2-maturity
  --image-stream ...` (or `--docker-image ...`) followed by
  `oc expose svc/nis2-maturity` creates the Service and Route for you.
- Health: the image has no separate health endpoint; use `/` (returns
  `index.html`, HTTP 200) for readiness/liveness if your project requires
  probes.

## 5. Updating content

Question and mapping text is data, not code (FR-C2): edit
`data/*.json`, run `npm run build:data`, commit the regenerated
`data/generated/*.js` files, rebuild the image and roll the Deployment
(`oc rollout restart deploy/nis2-maturity` or push a new image tag).
