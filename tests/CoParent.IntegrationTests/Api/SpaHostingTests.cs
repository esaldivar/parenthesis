using System.Net;
using System.Xml.Linq;
using Microsoft.AspNetCore.Hosting;

namespace CoParent.IntegrationTests.Api;

/// <summary>The API serves the Angular app same-origin, without swallowing API, health or tooling routes.</summary>
[Collection(ApiCollectionDefinition.Name)]
public sealed class SpaHostingTests(ApiFactory api)
{
    [Theory]
    [InlineData("/")]
    [InlineData("/calendar")]
    [InlineData("/kid/diary")]
    [InlineData("/sign-in?returnUrl=%2Fsettings")]
    public async Task Client_routes_get_the_app_shell_without_caching(string path)
    {
        var response = await api.CreateClient().GetAsync(path, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
        Assert.Contains(ApiFactory.SpaMarker, await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
        Assert.True(response.Headers.CacheControl?.NoCache);
        Assert.Equal("noindex", Assert.Single(response.Headers.GetValues("X-Robots-Tag")));
    }

    [Fact]
    public async Task Search_indexing_is_off_by_default_even_for_the_production_host()
    {
        using var factory = api.WithWebHostBuilder(builder => builder.UseEnvironment("Production"));
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Host = "parenthesisfamily.com";
        var cancellation = TestContext.Current.CancellationToken;

        Assert.Contains("Disallow: /", await client.GetStringAsync("/robots.txt", cancellation));
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/sitemap.xml", cancellation)).StatusCode);
        foreach (var path in new[] { "/", "/privacy" })
        {
            var page = await client.GetAsync(path, cancellation);
            Assert.Equal("noindex", Assert.Single(page.Headers.GetValues("X-Robots-Tag")));
        }
    }

    [Fact]
    public async Task Enabled_search_indexes_only_the_public_allowlist_at_the_production_host()
    {
        using var factory = api.WithWebHostBuilder(builder => builder.UseEnvironment("Production")
            .UseSetting("PublicSearch:Enabled", "true"));
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Host = "parenthesisfamily.com";
        var cancellation = TestContext.Current.CancellationToken;

        Assert.Contains("Sitemap: https://parenthesisfamily.com/sitemap.xml",
            await client.GetStringAsync("/robots.txt", cancellation));
        var response = await client.GetAsync("/sitemap.xml", cancellation);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/xml", response.Content.Headers.ContentType?.MediaType);
        Assert.False(response.Headers.Contains("X-Robots-Tag"));
        XNamespace sitemap = "http://www.sitemaps.org/schemas/sitemap/0.9";
        var urls = XDocument.Parse(await response.Content.ReadAsStringAsync(cancellation)).Descendants(sitemap + "loc");
        Assert.Equal(["https://parenthesisfamily.com/", "https://parenthesisfamily.com/privacy"], urls.Select(url => url.Value));
        foreach (var path in new[] { "/", "/privacy" })
        {
            var page = await client.GetAsync(path, cancellation);
            Assert.Equal(HttpStatusCode.OK, page.StatusCode);
            Assert.Contains(ApiFactory.SpaMarker, await page.Content.ReadAsStringAsync(cancellation));
            Assert.False(page.Headers.Contains("X-Robots-Tag"));
        }

        // Account pages and the app stay out of search, even though the home page links to sign-in and registration.
        foreach (var path in new[] { "/sign-in", "/register", "/calendar" })
        {
            var page = await client.GetAsync(path, cancellation);
            Assert.Equal("noindex", Assert.Single(page.Headers.GetValues("X-Robots-Tag")));
        }

        client.DefaultRequestHeaders.Host = "dev.parenthesisfamily.com";
        Assert.Contains("Disallow: /", await client.GetStringAsync("/robots.txt", cancellation));
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/sitemap.xml", cancellation)).StatusCode);
    }

    [Theory]
    [InlineData("/api")]
    [InlineData("/api/does-not-exist")]
    [InlineData("/api/families/not-a-guid")]
    [InlineData("/health/unknown")]
    [InlineData("/swagger/index.html")] // Swagger is Development-only.
    public async Task Api_and_tooling_paths_never_fall_back_to_the_app(string path)
    {
        var response = await api.CreateClient().GetAsync(path, TestContext.Current.CancellationToken);
        var body = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);

        Assert.NotEqual(HttpStatusCode.OK, response.StatusCode);
        Assert.DoesNotContain(ApiFactory.SpaMarker, body);
    }

    [Fact]
    public async Task The_landing_page_video_is_served_same_origin_with_range_requests()
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, ApiFactory.ExplainerVideoPath);
        request.Headers.Range = new System.Net.Http.Headers.RangeHeaderValue(0, 3);
        var response = await api.CreateClient().SendAsync(request, TestContext.Current.CancellationToken);

        // Mobile Safari only plays a video whose server answers byte ranges; the name is versioned because the file is
        // cached as immutable (#804).
        Assert.Equal(HttpStatusCode.PartialContent, response.StatusCode);
        Assert.Equal("video/mp4", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(4, (await response.Content.ReadAsByteArrayAsync(TestContext.Current.CancellationToken)).Length);
        Assert.Equal(TimeSpan.FromDays(365), response.Headers.CacheControl?.MaxAge);
    }

    [Theory]
    [InlineData("/ngsw-worker.js", "text/javascript")]
    [InlineData("/ngsw.json", "application/json")]
    [InlineData("/manifest.webmanifest", "application/manifest+json")]
    public async Task Service_worker_and_app_manifest_are_always_revalidated(string path, string mediaType)
    {
        var response = await api.CreateClient().GetAsync(path, TestContext.Current.CancellationToken);

        // A year-long cache would keep the installed app on an old version (#815).
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(mediaType, response.Content.Headers.ContentType?.MediaType);
        Assert.True(response.Headers.CacheControl?.NoCache);
        Assert.Null(response.Headers.CacheControl?.MaxAge);
    }

    [Fact]
    public async Task Hashed_build_files_are_cached_long_term()
    {
        var response = await api.CreateClient().GetAsync("/main-ABC123.js", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.Public);
        Assert.Equal(TimeSpan.FromDays(365), response.Headers.CacheControl?.MaxAge);
    }
}
