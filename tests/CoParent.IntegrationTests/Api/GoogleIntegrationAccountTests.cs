using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Http;

namespace CoParent.IntegrationTests.Api;

/// <summary>
/// One connected Google account per parent, shared by their Google integrations and separate from how they sign in
/// (#642). Google is never called: one fake answers for OAuth, Calendar and Photos, and issues each connection an ID token
/// for the account the test chooses. Synthetic data only.
/// </summary>
[Collection(ApiCollectionDefinition.Name)]
public sealed class GoogleIntegrationAccountTests(ApiFactory api) : IAsyncLifetime
{
    private const string ClientId = "test-integrations.apps.googleusercontent.com";
    private const string ClientSecret = "test-integrations-secret";
    private static readonly string[] _clients = ["google-calendar", "google-photos"];

    public async ValueTask InitializeAsync() => await api.ResetDatabaseAsync();

    public ValueTask DisposeAsync() => ValueTask.CompletedTask;

    [Fact]
    public async Task A_second_service_must_use_the_account_the_first_one_uses_and_never_silently_picks_another()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var dad = await ApiSession.SignedInAsync(host);
        var familyId = await dad.CreateFamilyAsync();

        google.Account = ("sub-dad-main", "dad.main@example.test");
        Assert.Equal(HttpStatusCode.OK, (await ConnectAsync(dad, google, Calendar(familyId))).StatusCode);

        // Photos now names that account and doesn't offer the account chooser.
        var query = await AuthorizeAsync(dad, Photos(familyId));
        Assert.Equal("dad.main@example.test", query["login_hint"].ToString());
        Assert.Equal("consent", query["prompt"].ToString());

        google.Account = ("sub-dad-other", "dad.other@example.test");
        var refused = await ConnectAsync(dad, google, Photos(familyId));
        Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
        Assert.Equal("dad.main@example.test", (await JsonAsync(refused)).GetProperty("accountEmail").GetString());
        Assert.Equal("NotConnected", (await JsonAsync(await dad.GetAsync(Photos(familyId)))).GetProperty("state").GetString());
        // The grant Google gave for the wrong account was revoked straight away.
        Assert.Contains(google.Revoked, t => t.StartsWith("refresh-", StringComparison.Ordinal));

        google.Account = ("sub-dad-main", "dad.main@example.test");
        Assert.Equal(HttpStatusCode.OK, (await ConnectAsync(dad, google, Photos(familyId))).StatusCode);
        Assert.Equal("dad.main@example.test", (await JsonAsync(await dad.GetAsync(Calendar(familyId)))).GetProperty("accountEmail").GetString());
        Assert.Equal("dad.main@example.test", (await JsonAsync(await dad.GetAsync(Photos(familyId)))).GetProperty("accountEmail").GetString());
    }

    [Fact]
    public async Task The_sign_in_Google_account_is_only_suggested_and_connecting_another_never_changes_how_the_parent_signs_in()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var mom = await ApiSession.SignedInAsync(host);
        var familyId = await mom.CreateFamilyAsync();
        var userId = (await JsonAsync(await mom.GetAsync("/api/me"))).GetProperty("id").GetGuid();
        // Mom signs in with Google as well as her password.
        await api.QueryScalarAsync<int>(
            "INSERT INTO identity.user_logins (login_provider, provider_key, provider_display_name, user_id) VALUES ('Google', 'sub-mom-login', 'mom.login@example.test', @user) RETURNING 1",
            ("user", userId));

        var query = await AuthorizeAsync(mom, Calendar(familyId));
        Assert.Equal("mom.login@example.test", query["login_hint"].ToString());
        // Only suggested: she can choose another account on Google's page.
        Assert.Contains("select_account", query["prompt"].ToString(), StringComparison.Ordinal);

        google.Account = ("sub-mom-work", "mom.work@example.test");
        Assert.Equal(HttpStatusCode.OK, (await ConnectAsync(mom, google, Calendar(familyId))).StatusCode);

        var signIn = await JsonAsync(await mom.GetAsync("/api/auth/google"));
        Assert.Equal("mom.login@example.test", signIn.GetProperty("email").GetString());
        Assert.Equal("mom.work@example.test", (await JsonAsync(await mom.GetAsync(Calendar(familyId)))).GetProperty("accountEmail").GetString());
    }

    [Fact]
    public async Task Changing_the_account_stops_the_old_sync_keeps_its_data_and_lets_a_new_account_connect()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var dad = await ApiSession.SignedInAsync(host);
        var familyId = await dad.CreateFamilyAsync();
        google.Account = ("sub-dad-old", "dad.old@example.test");
        await ConnectAsync(dad, google, Calendar(familyId));
        await ConnectAsync(dad, google, Photos(familyId));
        var calendars = google.Calendars.Count;

        // "Change account": every service is disconnected, keeping what's already in Google.
        Assert.Equal(HttpStatusCode.NoContent, (await dad.SendAsync(HttpMethod.Delete, $"{Calendar(familyId)}?keepData=true")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await dad.SendAsync(HttpMethod.Delete, $"{Photos(familyId)}?keepData=true")).StatusCode);

        Assert.Equal(calendars, google.Calendars.Count);
        Assert.DoesNotContain(google.Requests, r => r.StartsWith("DELETE", StringComparison.Ordinal));
        Assert.Equal(2, google.Revoked.Count);

        // Nothing requires the old account now: the new one connects with fresh consent.
        var query = await AuthorizeAsync(dad, Photos(familyId));
        Assert.False(query.ContainsKey("login_hint"));
        Assert.Contains("consent", query["prompt"].ToString(), StringComparison.Ordinal);
        google.Account = ("sub-dad-new", "dad.new@example.test");
        Assert.Equal(HttpStatusCode.OK, (await ConnectAsync(dad, google, Photos(familyId))).StatusCode);
        Assert.Equal("dad.new@example.test", (await JsonAsync(await dad.GetAsync(Photos(familyId)))).GetProperty("accountEmail").GetString());
    }

    [Fact]
    public async Task One_parents_Google_account_never_constrains_or_shows_for_the_other_parent()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        var f = await FamilyAsync(host);
        google.Account = ("sub-mom", "mom@example.test");
        await ConnectAsync(f.Mom, google, Calendar(f.FamilyId));

        var dadsView = await JsonAsync(await f.Dad.GetAsync(Calendar(f.FamilyId)));
        Assert.Equal("NotConnected", dadsView.GetProperty("state").GetString());
        Assert.Equal(JsonValueKind.Null, dadsView.GetProperty("accountEmail").ValueKind);
        var query = await AuthorizeAsync(f.Dad, Photos(f.FamilyId));
        Assert.False(query.ContainsKey("login_hint"));

        google.Account = ("sub-dad", "dad@example.test");
        Assert.Equal(HttpStatusCode.OK, (await ConnectAsync(f.Dad, google, Photos(f.FamilyId))).StatusCode);
        // Dad disconnecting leaves Mom's connection as it was.
        await f.Dad.SendAsync(HttpMethod.Delete, $"{Photos(f.FamilyId)}?keepData=true");
        Assert.Equal("mom@example.test", (await JsonAsync(await f.Mom.GetAsync(Calendar(f.FamilyId)))).GetProperty("accountEmail").GetString());
        f.Dispose();
    }

    [Fact]
    public async Task Reconnecting_a_service_keeps_its_own_account_and_an_unidentified_account_is_refused()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var dad = await ApiSession.SignedInAsync(host);
        var familyId = await dad.CreateFamilyAsync();

        // Google doesn't say which account was used: refused and revoked, so no account-less connection exists (#768).
        google.OmitIdToken = true;
        var unidentified = await ConnectAsync(dad, google, Calendar(familyId));
        Assert.Equal(HttpStatusCode.BadRequest, unidentified.StatusCode);
        Assert.Equal("NotConnected", (await JsonAsync(await dad.GetAsync(Calendar(familyId)))).GetProperty("state").GetString());
        Assert.NotEmpty(google.Revoked);
        google.OmitIdToken = false;

        google.Account = ("sub-dad-calendar", "dad.calendar@example.test");
        Assert.Equal(HttpStatusCode.OK, (await ConnectAsync(dad, google, Calendar(familyId))).StatusCode);

        // Reconnecting Calendar itself (as after Google access stopped) requires the account it already uses (#768).
        var query = await AuthorizeAsync(dad, Calendar(familyId));
        Assert.Equal("dad.calendar@example.test", query["login_hint"].ToString());
        Assert.DoesNotContain("select_account", query["prompt"].ToString(), StringComparison.Ordinal);
        google.Account = ("sub-dad-other", "dad.other@example.test");
        Assert.Equal(HttpStatusCode.Conflict, (await ConnectAsync(dad, google, Calendar(familyId))).StatusCode);
        Assert.Equal("dad.calendar@example.test", (await JsonAsync(await dad.GetAsync(Calendar(familyId)))).GetProperty("accountEmail").GetString());
    }

    private static string Calendar(Guid familyId) => $"/api/families/{familyId}/google-calendar";

    private static string Photos(Guid familyId) => $"/api/families/{familyId}/memories/google-photos";

    private static async Task<Dictionary<string, Microsoft.Extensions.Primitives.StringValues>> AuthorizeAsync(ApiSession parent, string path)
    {
        var response = await parent.PostAsync($"{path}/authorize");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return QueryHelpers.ParseQuery(new Uri((await JsonAsync(response)).GetProperty("url").GetString()!).Query);
    }

    private static async Task<HttpResponseMessage> ConnectAsync(ApiSession parent, FakeGoogle google, string path)
    {
        var query = await AuthorizeAsync(parent, path);
        google.ExpectedChallenge = query["code_challenge"].ToString();
        return await parent.PostAsync($"{path}/connect", new { code = FakeGoogle.GoodCode, state = query["state"].ToString() });
    }

    private WebApplicationFactory<Program> Host(FakeGoogle google) =>
        api.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("GoogleCalendar:ClientId", ClientId);
            builder.UseSetting("GoogleCalendar:ClientSecret", ClientSecret);
            builder.UseSetting("GoogleCalendar:BackgroundSync", "false");
            builder.UseSetting("GooglePhotos:ClientId", ClientId);
            builder.UseSetting("GooglePhotos:ClientSecret", ClientSecret);
            builder.UseSetting("GooglePhotos:BackgroundExport", "false");
            builder.ConfigureServices(services =>
            {
                foreach (var client in _clients)
                {
                    services.Configure<HttpClientFactoryOptions>(client, options => options.HttpMessageHandlerBuilderActions.Add(b => b.PrimaryHandler = google));
                }
            });
        });

    /// <summary>Dad and Mom in one family, both signed in.</summary>
    private static async Task<Family> FamilyAsync(WebApplicationFactory<Program> host)
    {
        var dad = await ApiSession.SignedInAsync(host, displayName: "Dad");
        var familyId = await dad.CreateFamilyAsync();
        var momEmail = ApiSession.NewEmail();
        await dad.PostAsync($"/api/families/{familyId}/invitations", new { email = momEmail });
        var token = QueryHelpers.ParseQuery(dad.Emails.LatestLink(momEmail, "invited").Query)["token"].ToString();
        var mom = await ApiSession.SignedInAsync(host, displayName: "Mom", email: momEmail);
        await mom.PostAsync("/api/invitations/accept", new { token });
        return new Family(dad, mom, familyId);
    }

    private sealed record Family(ApiSession Dad, ApiSession Mom, Guid FamilyId) : IDisposable
    {
        public void Dispose()
        {
            Dad.Dispose();
            Mom.Dispose();
        }
    }

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);

    /// <summary>Google's OAuth, Calendar and Photos endpoints, enough to connect and disconnect.</summary>
    private sealed class FakeGoogle : HttpMessageHandler
    {
        public const string GoodCode = "good-code";
        private int _issued;

        public (string Subject, string Email) Account { get; set; } = ("sub-default", "default@example.test");

        public string? ExpectedChallenge { get; set; }

        /// <summary>Google answers without saying which account was chosen.</summary>
        public bool OmitIdToken { get; set; }

        public ConcurrentDictionary<string, bool> Calendars { get; } = new();

        public ConcurrentBag<string> Revoked { get; } = [];

        public ConcurrentQueue<string> Requests { get; } = new();

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var url = request.RequestUri!;
            Requests.Enqueue($"{request.Method} {url.GetLeftPart(UriPartial.Path)}");
            var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancellationToken);
            var form = QueryHelpers.ParseQuery(body);
            switch (url.AbsolutePath)
            {
                case "/token" when form["grant_type"] == "authorization_code":
                    var challenge = WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.ASCII.GetBytes(form["code_verifier"].ToString())));
                    if (form["code"] != GoodCode || challenge != ExpectedChallenge || form["client_secret"] != ClientSecret)
                    {
                        return new HttpResponseMessage(HttpStatusCode.BadRequest);
                    }

                    var n = Interlocked.Increment(ref _issued);
                    return Json(new JsonObject
                    {
                        ["access_token"] = $"access-{n}",
                        ["refresh_token"] = $"refresh-{n}",
                        ["expires_in"] = 3599,
                        ["scope"] = "https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/photoslibrary.appendonly openid https://www.googleapis.com/auth/userinfo.email",
                        ["id_token"] = OmitIdToken ? null : IdToken(),
                    });
                case "/token":
                    return Json(new JsonObject { ["access_token"] = "access-refreshed", ["expires_in"] = 3599 });
                case "/revoke":
                    Revoked.Add(form["token"].ToString());
                    return new HttpResponseMessage(HttpStatusCode.OK);
                case "/calendar/v3/calendars" when request.Method == HttpMethod.Post:
                    var id = $"calendar-{Guid.NewGuid():N}";
                    Calendars[id] = true;
                    return Json(new JsonObject { ["id"] = id });
                default:
                    return new HttpResponseMessage(HttpStatusCode.NotFound);
            }
        }

        private string IdToken()
        {
            static string Part(JsonObject value) => WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(value.ToJsonString()));
            return $"{Part(new JsonObject { ["alg"] = "RS256", ["typ"] = "JWT" })}.{Part(new JsonObject
            {
                ["iss"] = "https://accounts.google.com",
                ["aud"] = ClientId,
                ["sub"] = Account.Subject,
                ["email"] = Account.Email,
                ["email_verified"] = true,
            })}.signature";
        }

        private static HttpResponseMessage Json(JsonNode body) =>
            new(HttpStatusCode.OK) { Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json") };
    }
}
