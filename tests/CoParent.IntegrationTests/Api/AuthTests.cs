using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace CoParent.IntegrationTests.Api;

[Collection(ApiCollectionDefinition.Name)]
public sealed class AuthTests(ApiFactory api) : IAsyncLifetime
{
    private ApiSession _session = null!;

    public async ValueTask InitializeAsync()
    {
        await api.ResetDatabaseAsync();
        _session = await ApiSession.StartAsync(api);
    }

    public ValueTask DisposeAsync()
    {
        _session.Dispose();
        return ValueTask.CompletedTask;
    }

    [Fact]
    public async Task Register_then_login_starts_a_session_for_that_user()
    {
        var email = ApiSession.NewEmail();

        await _session.RegisterConfirmedAsync(email, displayName: "Alex Rivera");
        Assert.Equal(HttpStatusCode.NoContent, (await _session.LoginAsync(email)).StatusCode);

        var me = await _session.GetAsync("/api/me");
        var body = await me.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        Assert.Equal(email, body.GetProperty("email").GetString());
        Assert.Equal("Alex Rivera", body.GetProperty("displayName").GetString());
        Assert.Equal(7, body.GetProperty("id").GetGuid().Version);
    }

    [Fact]
    public async Task A_fixed_business_date_does_not_expire_a_fresh_sign_in_cookie()
    {
        // A date beyond the cookie lifetime would make the browser discard a cookie issued on the business clock.
        api.Clock.SetUtcNow(DateTimeOffset.UtcNow.AddDays(-30));
        var email = ApiSession.NewEmail();
        await _session.RegisterConfirmedAsync(email);
        Assert.Equal(HttpStatusCode.NoContent, (await _session.LoginAsync(email)).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await _session.GetAsync("/api/me")).StatusCode);
    }

    [Fact]
    public async Task Advancing_business_time_does_not_renew_a_fresh_sign_in_cookie()
    {
        var email = ApiSession.NewEmail();
        await _session.RegisterConfirmedAsync(email);
        Assert.Equal(HttpStatusCode.NoContent, (await _session.LoginAsync(email)).StatusCode);

        api.Clock.Advance(TimeSpan.FromDays(2));
        using var me = await _session.GetAsync("/api/me");

        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        Assert.Null(ApiSession.FindSetCookie(me, "__Host-parenthesis"));
    }

    [Fact]
    public async Task Session_cookie_is_host_prefixed_secure_httponly_and_samesite_strict()
    {
        var email = ApiSession.NewEmail();
        await _session.RegisterConfirmedAsync(email);

        var login = await _session.PostAsync("/api/auth/login", new { email, password = ApiSession.Password });
        var cookie = ApiSession.FindSetCookie(login, "__Host-parenthesis")?.ToLowerInvariant();

        Assert.NotNull(cookie);
        Assert.Contains("secure", cookie, StringComparison.Ordinal);
        Assert.Contains("httponly", cookie, StringComparison.Ordinal);
        Assert.Contains("samesite=strict", cookie, StringComparison.Ordinal);
        Assert.Contains("path=/", cookie, StringComparison.Ordinal);
        Assert.DoesNotContain("domain=", cookie, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Registering_an_existing_email_looks_the_same_as_success()
    {
        var email = ApiSession.NewEmail();

        var first = await _session.RegisterAsync(email);
        var second = await _session.RegisterAsync(email, displayName: "Someone Else");

        Assert.Equal(HttpStatusCode.Accepted, first.StatusCode);
        Assert.Equal(first.StatusCode, second.StatusCode);
        Assert.Equal(
            await first.Content.ReadAsStringAsync(TestContext.Current.CancellationToken),
            await second.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task Short_password_is_rejected_with_a_validation_problem()
    {
        var response = await _session.RegisterAsync(ApiSession.NewEmail(), password: "too-short");
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(problem.GetProperty("errors").TryGetProperty("password", out _));
    }

    [Fact]
    public async Task Wrong_password_and_unknown_email_get_the_same_401()
    {
        var email = ApiSession.NewEmail();
        await _session.RegisterConfirmedAsync(email);

        var wrongPassword = await _session.LoginAsync(email, "not the right password");
        var unknownEmail = await _session.LoginAsync(ApiSession.NewEmail());

        Assert.Equal(HttpStatusCode.Unauthorized, wrongPassword.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, unknownEmail.StatusCode);
        Assert.Equal(await TitleAsync(wrongPassword), await TitleAsync(unknownEmail));
    }

    [Fact]
    public async Task Account_locks_after_five_failed_attempts()
    {
        var email = ApiSession.NewEmail();
        await _session.RegisterConfirmedAsync(email);

        for (var attempt = 0; attempt < 5; attempt++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await _session.LoginAsync(email, "wrong password!!")).StatusCode);
        }

        Assert.Equal(HttpStatusCode.Unauthorized, (await _session.LoginAsync(email)).StatusCode);
    }

    [Fact]
    public async Task Logout_ends_the_session()
    {
        var email = ApiSession.NewEmail();
        await _session.RegisterConfirmedAsync(email);
        await _session.LoginAsync(email);

        Assert.Equal(HttpStatusCode.NoContent, (await _session.PostAsync("/api/auth/logout")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _session.GetAsync("/api/me")).StatusCode);
    }

    [Fact]
    public async Task Me_without_a_session_returns_401_problem_not_a_redirect()
    {
        var response = await _session.GetAsync("/api/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Unsafe_request_without_antiforgery_token_is_rejected()
    {
        var response = await _session.PostAsync(
            "/api/auth/register",
            new { email = ApiSession.NewEmail(), password = ApiSession.Password, displayName = "Alex" },
            withAntiforgery: false);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("Invalid or missing antiforgery token.", await TitleAsync(response));
    }

    [Fact]
    public async Task Antiforgery_token_also_comes_as_a_header_that_works_without_reading_the_cookie()
    {
        // The iOS and Android apps keep cookies in the native store, where the web view can't read XSRF-TOKEN (ADR-0011).
        var email = ApiSession.NewEmail();
        await _session.RegisterConfirmedAsync(email);
        Assert.Equal(HttpStatusCode.NoContent, (await _session.LoginAsync(email)).StatusCode);

        var issued = await _session.Client.GetAsync("/api/antiforgery", TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.NoContent, issued.StatusCode);
        var token = Assert.Single(issued.Headers.GetValues("X-XSRF-TOKEN"));
        Assert.False(string.IsNullOrEmpty(token));

        using var write = new HttpRequestMessage(HttpMethod.Put, "/api/me/language")
        {
            Content = JsonContent.Create(new { language = "es-419" }),
        };
        write.Headers.Add("X-XSRF-TOKEN", token);
        var response = await _session.Client.SendAsync(write, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Login_is_rate_limited_per_client()
    {
        await using var limited = api.WithWebHostBuilder(b => b.UseSetting("Identity:AuthRateLimit:PermitLimit", "2"));
        using var session = await ApiSession.StartAsync(limited);
        var email = ApiSession.NewEmail();

        var statuses = new List<HttpStatusCode>();
        for (var attempt = 0; attempt < 3; attempt++)
        {
            statuses.Add((await session.LoginAsync(email, "wrong password!!")).StatusCode);
        }

        Assert.Equal([HttpStatusCode.Unauthorized, HttpStatusCode.Unauthorized, HttpStatusCode.TooManyRequests], statuses);
    }

    [Fact]
    public async Task An_invite_only_site_lets_only_listed_emails_sign_up()
    {
        var tester = ApiSession.NewEmail();
        var stranger = ApiSession.NewEmail();
        await using var inviteOnly = api.WithWebHostBuilder(b => b
            .UseSetting("Identity:SignUp:InviteOnly", "true")
            .UseSetting("Identity:SignUp:AllowedEmails", $"someone@example.test; {tester.ToUpperInvariant()}"));
        using var session = await ApiSession.StartAsync(inviteOnly);

        var listed = await session.PostAsync(
            "/api/auth/register", new { email = tester, password = ApiSession.Password, displayName = "Alex", termsVersion = ApiSession.TermsVersion });
        var unlisted = await session.PostAsync(
            "/api/auth/register", new { email = stranger, password = ApiSession.Password, displayName = "Sam", termsVersion = ApiSession.TermsVersion });

        Assert.Equal(HttpStatusCode.Accepted, listed.StatusCode);
        Assert.Single(session.Emails.SentTo(tester));
        Assert.Equal(HttpStatusCode.Forbidden, unlisted.StatusCode);
        Assert.Equal("Sign-up here is by invitation only.", await TitleAsync(unlisted));
        Assert.Empty(session.Emails.SentTo(stranger));
    }

    private static async Task<string?> TitleAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken))
            .GetProperty("title").GetString();
}
