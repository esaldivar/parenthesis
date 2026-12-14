using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace CoParent.IntegrationTests.Api;

/// <summary>
/// Email and password sign-up requires agreeing to the current Terms of Service (#878): the account and its acceptance
/// (account, exact version, server time) are saved together or not at all. Existing sign-in is unchanged. Synthetic data only.
/// </summary>
[Collection(ApiCollectionDefinition.Name)]
public sealed class TermsAcceptanceTests(ApiFactory api) : IAsyncLifetime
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
    public async Task The_current_terms_version_can_be_read_while_signed_out()
    {
        var response = await _session.GetAsync("/api/auth/terms");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(ApiSession.TermsVersion, (await JsonAsync(response)).GetProperty("version").GetString());
    }

    [Fact]
    public async Task Sign_up_records_the_exact_terms_version_with_the_server_time()
    {
        var email = ApiSession.NewEmail();
        var before = DateTimeOffset.UtcNow;

        await _session.RegisterConfirmedAsync(email);

        var id = await UserIdAsync(email);
        Assert.Equal(ApiSession.TermsVersion, await api.QueryScalarAsync<string>(
            "SELECT terms_version FROM identity.terms_acceptances WHERE user_id = @id", ("id", id)));
        var acceptedAt = await api.QueryScalarAsync<DateTime>(
            "SELECT accepted_at FROM identity.terms_acceptances WHERE user_id = @id", ("id", id));
        Assert.InRange(new DateTimeOffset(acceptedAt, TimeSpan.Zero), before.AddSeconds(-5), DateTimeOffset.UtcNow.AddSeconds(5));
        Assert.Equal(HttpStatusCode.NoContent, (await _session.LoginAsync(email)).StatusCode);
    }

    [Fact]
    public async Task Sign_up_without_agreeing_is_refused_and_makes_no_account()
    {
        var email = ApiSession.NewEmail();

        var response = await _session.PostAsync(
            "/api/auth/register", new { email, password = ApiSession.Password, displayName = "Alex Rivera" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await JsonAsync(response)).GetProperty("errors").TryGetProperty("terms", out _));
        Assert.Equal(0L, await AccountsAsync(email));
        Assert.Empty(_session.Emails.SentTo(email));
    }

    [Fact]
    public async Task Sign_up_with_an_older_terms_version_asks_to_agree_to_the_current_one()
    {
        var email = ApiSession.NewEmail();

        var response = await _session.PostAsync(
            "/api/auth/register", new { email, password = ApiSession.Password, displayName = "Alex Rivera", termsVersion = "2026-01-01" });

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var problem = await JsonAsync(response);
        Assert.Equal("terms-changed", problem.GetProperty("reason").GetString());
        Assert.Equal(ApiSession.TermsVersion, problem.GetProperty("termsVersion").GetString());
        Assert.Equal(0L, await AccountsAsync(email));
        Assert.Empty(_session.Emails.SentTo(email));
    }

    [Fact]
    public async Task No_account_is_kept_when_the_acceptance_cannot_be_saved_and_a_retry_works()
    {
        var email = ApiSession.NewEmail();

        await using (await TermsAcceptanceFailure.StartAsync(api))
        {
            var failed = await _session.RegisterAsync(email);
            Assert.Equal(HttpStatusCode.ServiceUnavailable, failed.StatusCode);
        }

        Assert.Equal(0L, await AccountsAsync(email));
        Assert.Empty(_session.Emails.SentTo(email));

        await _session.RegisterConfirmedAsync(email);
        Assert.Equal(1L, await AccountsAsync(email));
        Assert.Equal(1L, await AcceptancesAsync(email));
    }

    [Fact]
    public async Task Registering_the_same_email_again_adds_no_second_account_or_acceptance()
    {
        var email = ApiSession.NewEmail();
        await _session.RegisterConfirmedAsync(email);

        Assert.Equal(HttpStatusCode.Accepted, (await _session.RegisterAsync(email)).StatusCode);

        Assert.Equal(1L, await AccountsAsync(email));
        Assert.Equal(1L, await AcceptancesAsync(email));
    }

    [Fact]
    public async Task Concurrent_sign_ups_for_one_email_make_one_account_and_answer_alike()
    {
        var email = ApiSession.NewEmail();

        HttpResponseMessage[] responses;
        await using (await SlowAccountCreation.StartAsync(api))
        {
            // Both pass Identity's duplicate checks; the database's unique constraint refuses the second insert.
            responses = await Task.WhenAll(_session.RegisterAsync(email), _session.RegisterAsync(email));
        }

        Assert.All(responses, response => Assert.Equal(HttpStatusCode.Accepted, response.StatusCode));
        Assert.Equal(1L, await AccountsAsync(email));
        Assert.Equal(1L, await AcceptancesAsync(email));
    }

    [Fact]
    public async Task An_account_with_no_acceptance_record_still_signs_in()
    {
        var email = ApiSession.NewEmail();
        await _session.RegisterConfirmedAsync(email);
        // As for parents who signed up before #878: renewed acceptance for existing accounts is separate work.
        await api.QueryScalarAsync<object>(
            "DELETE FROM identity.terms_acceptances WHERE user_id = @id", ("id", await UserIdAsync(email)));

        Assert.Equal(HttpStatusCode.NoContent, (await _session.LoginAsync(email)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _session.GetAsync("/api/me")).StatusCode);
    }

    private async Task<Guid> UserIdAsync(string email) =>
        await api.QueryScalarAsync<Guid>("SELECT id FROM identity.users WHERE normalized_email = upper(@email)", ("email", email));

    private async Task<long> AccountsAsync(string email) =>
        await api.QueryScalarAsync<long>("SELECT count(*) FROM identity.users WHERE normalized_email = upper(@email)", ("email", email));

    private async Task<long> AcceptancesAsync(string email) =>
        await api.QueryScalarAsync<long>(
            """
            SELECT count(*) FROM identity.terms_acceptances a JOIN identity.users u ON u.id = a.user_id
            WHERE u.normalized_email = upper(@email)
            """,
            ("email", email));

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);
}
