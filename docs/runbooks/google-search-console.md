# Google Search Console launch

Tracking issues [#110](https://github.com/esaldivar/parenthesis/issues/110) and
[#111](https://github.com/esaldivar/parenthesis/issues/111).

## Status (December 4, 2026)

| Step | State | Evidence |
| --- | --- | --- |
| Domain ownership | Not verified | No `google-site-verification` TXT record on `parenthesisfamily.com` (public DNS, December 2, 2026). |
| Production site | Not live | No A record for `parenthesisfamily.com` (December 2, 2026); production deploys are owner-approved. |
| Sitemap code | In `develop` and `release/0.5.0`, off by default | Allowlist `/` and `/privacy`; `SpaHostingTests` cover off-by-default, the enabled production host and the Development host (CI green on `release/0.5.0` at `ea7917f`). |
| Development | Deployed `153d44e` on December 3, 2026 | Not crawlable by design: `PublicSearch:Enabled` is unset and the host isn't the production host. |
| Sitemap submission | Not started | Waits for verification, a live production site and the owner's authorization. |

Domain verification can be done now, before launch. Sitemap submission can't: Google would fetch a sitemap that
doesn't exist yet.

## Verify ownership (owner, about 10 minutes plus DNS propagation)

1. Open [Search Console](https://search.google.com/search-console), signed in with the Google account that owns the
   Parenthesis Google Cloud projects. Choose **Add property**, select the **Domain** box (not URL prefix), enter
   `parenthesisfamily.com` and select **Continue**.
2. Copy the TXT value Google shows. It starts with `google-site-verification=`.
3. At the DNS host for `parenthesisfamily.com` (the same place the `dev` CNAME, Brevo and email records live), add a
   record: type **TXT**, name **`@`** (the root domain), content the copied value, default TTL. Leave the existing
   SPF and Brevo TXT records as they are.
4. Back in Search Console, select **Verify**. If it fails, wait a few minutes and retry; propagation can take up to
   a day. Check from a terminal with `nslookup -type=TXT parenthesisfamily.com 8.8.8.8` (Windows or macOS) and look
   for the `google-site-verification=` line.
5. Keep the record permanently: removing it un-verifies the property. A Domain property also covers
   `dev.parenthesisfamily.com`; Development stays out of search because its `robots.txt` disallows everything and
   every page sends `X-Robots-Tag: noindex`.
6. Record the verification date in #111. The same verification satisfies the "verified domain" requirement for
   Google Auth Platform branding (#643).

See [Google's property verification instructions](https://support.google.com/webmasters/answer/9008080).

## Check Development (anyone, any time)

From a terminal (Windows PowerShell: use `curl.exe`):

```bash
curl -s https://dev.parenthesisfamily.com/robots.txt            # expect: User-agent: *  Disallow: /
curl -s -o /dev/null -w "%{http_code}\n" https://dev.parenthesisfamily.com/sitemap.xml   # expect: 404
curl -sI https://dev.parenthesisfamily.com/privacy | grep -i x-robots-tag               # expect: noindex
```

Any other result means Development could be indexed; stop and open an issue before launch.

## Submit the production sitemap (owner, after launch approval)

1. Review the search URL list in `PublicSearchIndexingExtensions.cs`. It lists the public home page (`/`, the
   signed-out landing page from #804) and the public Privacy Notice (`/privacy`). Add a path only when it serves
   canonical public content without signing in. `/sign-in` and `/register` stay out of the list (and `noindex`) even
   though the home page links to them.
2. After launch approval, set `PublicSearch__Enabled=true` on the production app through its normal
   configuration process. On `https://parenthesisfamily.com`, confirm `/robots.txt` lists the production
   sitemap and `/sitemap.xml` returns XML. Confirm every listed URL returns its public page without
   `X-Robots-Tag: noindex`, and inspect its metadata and social preview.
3. Confirm sign-in and family routes return `X-Robots-Tag: noindex`. Check authenticated APIs still enforce
   authorization independently. On Development, confirm `/robots.txt` disallows crawling and `/sitemap.xml`
   returns 404.
4. Only with the owner's authorization to submit: in Search Console, open **Sitemaps** and submit `https://parenthesisfamily.com/sitemap.xml`. Check
   the fetch status and discovered URL count, then inspect each listed URL in **URL Inspection**.
   See [Google's sitemap submission guide](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).
5. Review **Page indexing** for unexpected exclusions or canonical choices and **Performance** for
   impressions and search queries. Update the application allowlist as public pages launch or retire.

Record the verification date, sitemap outcome, and any URL inspection follow-ups in #111.
