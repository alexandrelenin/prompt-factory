---
phase: 08-cloudflare-access-cleanup
created: 2026-05-26
---

# CF Access Removal Log

Single source of truth for CFA-02 evidence. The BEFORE block (plan 08-01) captures the pre-change redirect chain that proves Cloudflare Access intercepts `prompt-factory.institutosintonia.com.br`. The AFTER block (plan 08-03) captures the post-change chain proving Access has been removed.

## BEFORE removal — pre-change baseline

- **Captured:** 2026-05-27T00:32:37Z
- **From host:** druska (Ubuntu VPS, no Sintonia SSO cookies, no CF Access session cookies — fresh `curl` invocation per D-07)
- **Target:** `https://prompt-factory.institutosintonia.com.br/`

### Command A — summary (machine-parseable)

```
$ curl -v -L -o /dev/null -s -w "REDIRECTS:%{num_redirects}\nFINAL_URL:%{url_effective}\nHTTP:%{http_code}\n" https://prompt-factory.institutosintonia.com.br/

REDIRECTS:1
FINAL_URL:https://sintonia.cloudflareaccess.com/cdn-cgi/access/login/prompt-factory.institutosintonia.com.br?kid=e7cc487925fc00d3eceda14af9f75996ec53cb1756a0f6039f0098e154441bb9&meta=<JWT>&redirect_url=%2F
HTTP:200
```

Final URL host: `sintonia.cloudflareaccess.com`. This proves Cloudflare Access is in the path — exactly the layer being removed in plan 08-02.

### Command B — verbose chain (verbatim, abridged TLS chatter)

```
$ curl -v -L https://prompt-factory.institutosintonia.com.br/ 2>&1 | head -200

* Host prompt-factory.institutosintonia.com.br:443 was resolved.
* IPv6: 2606:4700:3034::ac43:b4b7, 2606:4700:3037::6815:1242
* IPv4: 172.67.180.183, 104.21.18.66
* Connected to prompt-factory.institutosintonia.com.br (2606:4700:3034::ac43:b4b7) port 443
* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384 / X25519 / id-ecPublicKey
* Server certificate:
*  subject: CN=institutosintonia.com.br
*  issuer: C=US; O=Google Trust Services; CN=WE1
*  SSL certificate verify ok.
* using HTTP/2
* [HTTP/2] [1] OPENED stream for https://prompt-factory.institutosintonia.com.br/
> GET / HTTP/2
> Host: prompt-factory.institutosintonia.com.br
> User-Agent: curl/8.5.0
> Accept: */*
>

# === First response: 302 from prompt-factory.institutosintonia.com.br ===
< HTTP/2 302
< date: Wed, 27 May 2026 00:32:38 GMT
< content-type: text/html; charset=UTF-8
< location: https://sintonia.cloudflareaccess.com/cdn-cgi/access/login/prompt-factory.institutosintonia.com.br?kid=e7cc487925fc00d3eceda14af9f75996ec53cb1756a0f6039f0098e154441bb9&meta=<JWT>&redirect_url=%2F
< cache-control: private, max-age=0, no-store, no-cache, must-revalidate, post-check=0, pre-check=0
< www-authenticate: Cloudflare-Access resource_metadata="https://prompt-factory.institutosintonia.com.br/.well-known/cloudflare-access-protected-resource/"
< set-cookie: CF_AppSession=0dd69c5be4f4c17f; Expires=Thu, 28 May 2026 00:32:38 GMT; Path=/; Secure; HttpOnly
< expires: Thu, 01 Jan 1970 00:00:01 GMT
< access-control-allow-credentials: true
< server: cloudflare
< cf-ray: a020ec6e8ead6635-ATL
< alt-svc: h3=":443"; ma=86400
<
* Connection #0 to host prompt-factory.institutosintonia.com.br left intact

# === Follow redirect to Cloudflare Access SSO ===
* Issue another request to this URL: 'https://sintonia.cloudflareaccess.com/cdn-cgi/access/login/prompt-factory.institutosintonia.com.br?kid=...'
* Host sintonia.cloudflareaccess.com:443 was resolved.
* IPv6: 2606:4700:300a::6813:c21d, 2606:4700:300a::6813:c31d
* IPv4: 104.19.194.29, 104.19.195.29
* Connected to sintonia.cloudflareaccess.com (2606:4700:300a::6813:c21d) port 443
* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384 / X25519 / id-ecPublicKey
* Server certificate:
*  subject: CN=*.cloudflareaccess.com
*  subjectAltName: host "sintonia.cloudflareaccess.com" matched cert's "*.cloudflareaccess.com"
*  issuer: C=US; O=Google Trust Services; CN=WE1
* using HTTP/2
> GET /cdn-cgi/access/login/prompt-factory.institutosintonia.com.br?kid=... HTTP/2
> Host: sintonia.cloudflareaccess.com
> User-Agent: curl/8.5.0
> Accept: */*
>

# === Second response: 200 — CF Access login page (HTML) ===
< HTTP/2 200
< date: Wed, 27 May 2026 00:32:38 GMT
< content-type: text/html
< content-length: 30201
< set-cookie: CF_Session=noLE5Q2bqb4iGjbT9; Path=/; Secure; Expires=Wed, 27 May 2026 04:32:38 GMT; HttpOnly; SameSite=none
< strict-transport-security: max-age=31536000; includeSubDomains
< cf-access-domain: prompt-factory.institutosintonia.com.br
< content-security-policy: frame-ancestors 'none'; connect-src 'self' http://127.0.0.1:*; default-src https: 'unsafe-inline'
< server: cloudflare
< cf-ray: a020ec6f4b2c570d-ATL
<
<!DOCTYPE html>
<html>
  <head>
    <title>Sign in ・ Cloudflare Access</title>
    ...
    <article id="data" data-auto-redirect-to-identity="false" data-auto-redirect-url="" data-message="">
    </article>
    ...
  </head>
  <body>
    <div class="Content">
      <div class="base_AccessLogo"> ... </div>
      <div class="AuthBox">
        <div class="AuthBox-body">
          <a class="OrgAvatarLink" href=''>
            <div class="OrgAvatarLink-title">sintonia.cloudflareaccess.com</div>
          </a>
          <div class="AuthBox-App">
            <div class="App-name">Log in to Prompt Factory</div>
            ...
```

### What this proves

- The first hop terminates at `prompt-factory.institutosintonia.com.br` with a **302** whose `Location` header points to `sintonia.cloudflareaccess.com/cdn-cgi/access/login/...`.
- The `www-authenticate: Cloudflare-Access` header on that 302 is the canonical fingerprint of the Cloudflare Access middleware.
- The second hop lands on the Cloudflare Access login page (HTML title `Sign in ・ Cloudflare Access`, body shows the org `sintonia.cloudflareaccess.com` and the application name `Log in to Prompt Factory`).
- The full file containing the verbatim curl output (~40 KB, including the long opaque JWT in the `Location` query) is preserved at the orchestrator transcript level; the key fields above are sufficient evidence for CFA-02 BEFORE per D-07.

Expected behavior after plan 08-02 deletes the application: the first `GET /` should NOT 302 to `cloudflareaccess.com`; the redirect chain should terminate on `prompt-factory.institutosintonia.com.br` (the React app's own `/login` route).

## AFTER removal — post-change verification

<!-- Populated by plan 08-03. Empty placeholder until then. -->
