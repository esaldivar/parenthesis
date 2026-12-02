# Google Search Console launch

Tracking issues [#110](https://github.com/esaldivar/parenthesis/issues/110) and
[#111](https://github.com/esaldivar/parenthesis/issues/111).

## Verify ownership

1. In Search Console, select **Add property → Domain** and enter `parenthesisfamily.com`.
2. The owner publishes the TXT record supplied by Google on the root domain, then clicks **Verify**.
   Keep the record after verification. This can be completed before the public pages launch.
   See [Google's property verification instructions](https://support.google.com/webmasters/answer/9008080).

## Submit the production sitemap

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
4. In Search Console, open **Sitemaps** and submit `https://parenthesisfamily.com/sitemap.xml`. Check
   the fetch status and discovered URL count, then inspect each listed URL in **URL Inspection**.
   See [Google's sitemap submission guide](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).
5. Review **Page indexing** for unexpected exclusions or canonical choices and **Performance** for
   impressions and search queries. Update the application allowlist as public pages launch or retire.

Record the verification date, sitemap outcome, and any URL inspection follow-ups in #111.
