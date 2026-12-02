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
        var privacy = await client.GetAsync("/privacy", cancellation);
        Assert.Equal("noindex", Assert.Single(privacy.Headers.GetValues("X-Robots-Tag")));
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
        Assert.Equal("https://parenthesisfamily.com/privacy", Assert.Single(urls).Value);
        var privacy = await client.GetAsync("/privacy", cancellation);
        Assert.Equal(HttpStatusCode.OK, privacy.StatusCode);
        Assert.False(privacy.Headers.Contains("X-Robots-Tag"));
        var calendar = await client.GetAsync("/calendar", cancellation);
        Assert.Equal("noindex", Assert.Single(calendar.Headers.GetValues("X-Robots-Tag")));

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
    public async Task Hashed_build_files_are_cached_long_term()
    {
        var response = await api.CreateClient().GetAsync("/main-ABC123.js", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.Public);
        Assert.Equal(TimeSpan.FromDays(365), response.Headers.CacheControl?.MaxAge);
    }
}
