using System.Xml.Linq;

namespace CoParent.Api.Hosting;

internal static class PublicSearchIndexingExtensions
{
    private const string ProductionHost = "parenthesisfamily.com";
    private const string ProductionOrigin = "https://" + ProductionHost;
    // Add only canonical, anonymously accessible pages approved for public search: the public home page (#804) and
    // the Privacy Notice (#416).
    private static readonly string[] _publicPages = ["/", "/privacy"];

    public static void UsePublicSearchIndexing(this WebApplication app)
    {
        app.Use(async (context, next) =>
        {
            var path = context.Request.Path.Value;
            if (!IsPublicSearchHost(app, context) ||
                (path is not ("/robots.txt" or "/sitemap.xml") &&
                 !_publicPages.Contains(path, StringComparer.Ordinal)))
            {
                context.Response.Headers["X-Robots-Tag"] = "noindex";
            }

            await next(context);
        });
    }

    public static void MapPublicSearchIndexing(this WebApplication app)
    {
        app.MapMethods("/robots.txt", ["GET", "HEAD"], (HttpContext context) =>
        {
            context.Response.Headers.CacheControl = "no-cache";
            return Results.Text(IsPublicSearchHost(app, context)
                ? $"User-agent: *\nDisallow:\nSitemap: {ProductionOrigin}/sitemap.xml\n"
                : "User-agent: *\nDisallow: /\n");
        }).AllowAnonymous();

        app.MapMethods("/sitemap.xml", ["GET", "HEAD"], (HttpContext context) =>
        {
            context.Response.Headers.CacheControl = "no-cache";
            if (!IsPublicSearchHost(app, context))
            {
                return Results.NotFound();
            }

            XNamespace sitemap = "http://www.sitemaps.org/schemas/sitemap/0.9";
            var document = new XElement(sitemap + "urlset", _publicPages.Select(path =>
                new XElement(sitemap + "url", new XElement(sitemap + "loc", ProductionOrigin + path))));
            return Results.Text(document.ToString(), "application/xml");
        }).AllowAnonymous();
    }

    private static bool IsPublicSearchHost(WebApplication app, HttpContext context) =>
        app.Configuration.GetValue<bool>("PublicSearch:Enabled") &&
        app.Environment.IsProduction() &&
        string.Equals(context.Request.Host.Host, ProductionHost, StringComparison.OrdinalIgnoreCase) &&
        context.Request.Host.Port is null or 443;
}
