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
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace CoParent.IntegrationTests.Api;

/// <summary>
/// Sign in with Google and safe account linking (#642). Google is never called: a fake answers its token and signing-key
/// endpoints, issuing ID tokens signed with a test key for the identity each test chooses. Synthetic data only.
/// </summary>
[Collection(ApiCollectionDefinition.Name)]
public sealed class GoogleSignInTests(ApiFactory api) : IAsyncLifetime
{
    private const string ClientId = "test-sign-in.apps.googleusercontent.com";
    private const string ClientSecret = "test-sign-in-secret";

    public async ValueTask InitializeAsync() => await api.ResetDatabaseAsync();

    public ValueTask DisposeAsync() => ValueTask.CompletedTask;

    [Fact]
    public async Task Off_without_a_client_and_Google_is_never_called()
    {
        var google = new FakeGoogle();
        using var host = Host(google, configured: false);
        using var browser = await ApiSession.StartAsync(host);

        var start = await browser.PostAsync("/api/auth/google/start", new { intent = "SignIn" });

        Assert.Equal(HttpStatusCode.Conflict, start.StatusCode);
        Assert.False((await JsonAsync(await browser.GetAsync("/api/auth/google/available"))).GetProperty("available").GetBoolean());
        Assert.Empty(google.Requests);
    }

    [Fact]
    public async Task Asks_only_for_the_sign_in_scopes_with_PKCE_a_nonce_and_a_browser_bound_state()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var browser = await ApiSession.StartAsync(host);

        Assert.True((await JsonAsync(await browser.GetAsync("/api/auth/google/available"))).GetProperty("available").GetBoolean());
        var response = await browser.PostAsync("/api/auth/google/start", new { intent = "SignIn" });
        var url = new Uri((await JsonAsync(response)).GetProperty("url").GetString()!);
        var query = QueryHelpers.ParseQuery(url.Query);

        Assert.Equal("https://accounts.google.com/o/oauth2/v2/auth", url.GetLeftPart(UriPartial.Path));
        Assert.Equal("openid email profile", query["scope"].ToString());
        Assert.Equal("false", query["include_granted_scopes"].ToString());
        Assert.False(query.ContainsKey("access_type"));
        Assert.Equal(ClientId, query["client_id"].ToString());
        Assert.Equal($"{ApiFactory.PublicBaseUrl}/sign-in/google", query["redirect_uri"].ToString());
        Assert.Equal("S256", query["code_challenge_method"].ToString());
        Assert.False(string.IsNullOrEmpty(query["nonce"].ToString()));
        var cookie = ApiSession.FindSetCookie(response, "__Host-parenthesis-google");
        Assert.NotNull(cookie);
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("secure", cookie, StringComparison.OrdinalIgnoreCase);
        // Lax: Google's redirect back is a cross-site navigation. The binding is still checked on the same-origin POST.
        Assert.Contains("samesite=lax", cookie, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task A_new_parent_with_a_verified_Google_email_gets_an_account_with_no_password_and_onboarding_next()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var browser = await ApiSession.StartAsync(host);
        var email = ApiSession.NewEmail();
        google.Next = new Identity("google-sub-new", email, Name: "Sam Rivera");

        var result = await SignInAsync(browser, google, language: "es-419");

        Assert.Equal("Created", result.GetProperty("outcome").GetString());
        var me = await JsonAsync(await browser.GetAsync("/api/me"));
        Assert.Equal(email, me.GetProperty("email").GetString());
        Assert.Equal("Sam Rivera", me.GetProperty("displayName").GetString());
        Assert.Equal("es-419", me.GetProperty("language").GetString());
        // No family yet: the same onboarding as an email registration comes next.
        Assert.Empty((await JsonAsync(await browser.GetAsync("/api/me/families"))).EnumerateArray());
        var status = await JsonAsync(await browser.GetAsync("/api/auth/google"));
        Assert.True(status.GetProperty("linked").GetBoolean());
        Assert.Equal(email, status.GetProperty("email").GetString());
        Assert.False(status.GetProperty("hasPassword").GetBoolean());
        Assert.False(status.GetProperty("canUnlink").GetBoolean());
        // Google verified the address; no confirmation email is sent.
        Assert.Empty(browser.Emails.SentTo(email));

        // Signing in again with the same Google account reaches the same account.
        using var other = await ApiSession.StartAsync(host);
        Assert.Equal("SignedIn", (await SignInAsync(other, google)).GetProperty("outcome").GetString());
        Assert.Equal(me.GetProperty("id").GetGuid(), (await JsonAsync(await other.GetAsync("/api/me"))).GetProperty("id").GetGuid());
    }

    [Fact]
    public async Task An_unverified_Google_email_never_makes_or_reaches_an_account()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        var email = ApiSession.NewEmail();
        using var owner = await ApiSession.SignedInAsync(host, email: email);
        using var attacker = await ApiSession.StartAsync(host);
        google.Next = new Identity("google-sub-unverified", email, Verified: false);

        var response = await CompleteAsync(attacker, google, await StartAsync(attacker));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await attacker.GetAsync("/api/me")).StatusCode);

        // Nor does it sign in to an account that Google account was already linked to, or link from Settings (#768).
        using var linkedOwner = await ApiSession.StartAsync(host);
        google.Next = new Identity("google-sub-later-unverified", ApiSession.NewEmail());
        await SignInAsync(linkedOwner, google);
        google.Next = google.Next with { Verified = false };
        using var later = await ApiSession.StartAsync(host);
        Assert.Equal(HttpStatusCode.Forbidden, (await CompleteAsync(later, google, await StartAsync(later))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await later.GetAsync("/api/me")).StatusCode);
        google.Next = new Identity("google-sub-link-unverified", ApiSession.NewEmail(), Verified: false);
        Assert.Equal(HttpStatusCode.Forbidden, (await CompleteAsync(owner, google, await StartAsync(owner, "Link"))).StatusCode);
    }

    [Fact]
    public async Task A_Google_email_matching_an_existing_account_never_reaches_it_without_the_password_and_explicit_linking()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        var email = ApiSession.NewEmail();
        using var owner = await ApiSession.SignedInAsync(host, email: email);
        using var browser = await ApiSession.StartAsync(host);
        google.Next = new Identity("google-sub-existing", email);

        var pending = await SignInAsync(browser, google);

        Assert.Equal("LinkRequired", pending.GetProperty("outcome").GetString());
        Assert.True(pending.GetProperty("hasPassword").GetBoolean());
        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/me")).StatusCode);
        var link = pending.GetProperty("linkToken").GetString();

        // Confirming before the password proves the account does nothing.
        Assert.Equal(HttpStatusCode.BadRequest, (await browser.PostAsync("/api/auth/google/link/confirm", new { linkToken = link })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await browser.PostAsync("/api/auth/google/link/password", new { linkToken = link, password = "not the password at all" })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/me")).StatusCode);

        var proven = await JsonAsync(await browser.PostAsync("/api/auth/google/link/password", new { linkToken = link, password = ApiSession.Password }));
        Assert.Equal("ConfirmLink", proven.GetProperty("outcome").GetString());
        // Still nothing linked or signed in until "Link Google".
        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/me")).StatusCode);
        Assert.False((await JsonAsync(await owner.GetAsync("/api/auth/google"))).GetProperty("linked").GetBoolean());

        var linked = await JsonAsync(await browser.PostAsync("/api/auth/google/link/confirm", new { linkToken = proven.GetProperty("linkToken").GetString() }));
        Assert.Equal("Linked", linked.GetProperty("outcome").GetString());
        Assert.Equal(email, (await JsonAsync(await browser.GetAsync("/api/me"))).GetProperty("email").GetString());

        using var later = await ApiSession.StartAsync(host);
        Assert.Equal("SignedIn", (await SignInAsync(later, google)).GetProperty("outcome").GetString());
    }

    [Fact]
    public async Task Linking_can_be_proven_by_an_emailed_link_that_still_asks_to_confirm_and_works_once()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        var email = ApiSession.NewEmail();
        using var owner = await ApiSession.SignedInAsync(host, email: email);
        using var browser = await ApiSession.StartAsync(host);
        google.Next = new Identity("google-sub-emailed", email);
        var pending = await SignInAsync(browser, google);

        var sent = await browser.PostAsync("/api/auth/google/link/email", new { linkToken = pending.GetProperty("linkToken").GetString() });
        Assert.Equal(HttpStatusCode.Accepted, sent.StatusCode);
        var token = QueryHelpers.ParseQuery(browser.Emails.LatestLink(email, "Google").Query)["token"].ToString();
        Assert.Equal("/link-google", browser.Emails.LatestLink(email, "Google").AbsolutePath);

        // Opening the link only shows what would be linked.
        using var inbox = await ApiSession.StartAsync(host);
        var details = await JsonAsync(await inbox.PostAsync("/api/auth/google/link/email-details", new { token }));
        Assert.Equal(email, details.GetProperty("email").GetString());
        Assert.False((await JsonAsync(await owner.GetAsync("/api/auth/google"))).GetProperty("linked").GetBoolean());

        var linked = await inbox.PostAsync("/api/auth/google/link/email-confirm", new { token });
        var again = await inbox.PostAsync("/api/auth/google/link/email-confirm", new { token });

        Assert.Equal(HttpStatusCode.OK, linked.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, again.StatusCode);
        // The emailed link links; it doesn't sign anyone in.
        Assert.Equal(HttpStatusCode.Unauthorized, (await inbox.GetAsync("/api/me")).StatusCode);
        using var later = await ApiSession.StartAsync(host);
        Assert.Equal("SignedIn", (await SignInAsync(later, google)).GetProperty("outcome").GetString());
    }

    [Fact]
    public async Task A_sign_in_started_in_another_browser_or_with_a_forged_or_replayed_token_fails()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var victim = await ApiSession.StartAsync(host);
        using var attacker = await ApiSession.StartAsync(host);
        google.Next = new Identity("google-sub-attacker", ApiSession.NewEmail());

        // Login CSRF: an attacker's callback opened in the victim's browser lacks the attacker's browser cookie.
        var attackerStart = await StartAsync(attacker);
        Assert.Equal(HttpStatusCode.BadRequest, (await CompleteAsync(victim, google, attackerStart)).StatusCode);

        // A token for another client, an expired one, a wrong nonce or a bad signature are all refused.
        foreach (var tamper in new Action<FakeGoogle>[]
        {
            g => g.Audience = "someone-else.apps.googleusercontent.com",
            g => g.Lifetime = TimeSpan.FromMinutes(-10),
            g => g.NonceOverride = "not-the-nonce",
            g => g.Issuer = "https://evil.example",
            g => g.SignWithStrangerKey = true,
        })
        {
            google.Reset();
            tamper(google);
            using var browser = await ApiSession.StartAsync(host);
            var response = await CompleteAsync(browser, google, await StartAsync(browser));
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/me")).StatusCode);
        }
    }

    [Fact]
    public async Task A_parent_links_Google_from_Settings_after_proving_their_password_and_unlinks_only_with_another_way_in()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var parent = await ApiSession.SignedInAsync(host);
        // A different Google address than the Parenthesis one is fine for linking.
        google.Next = new Identity("google-sub-settings", ApiSession.NewEmail());

        var pending = await CompleteAsync(parent, google, await StartAsync(parent, "Link"));
        var view = await JsonAsync(pending);
        Assert.Equal("LinkRequired", view.GetProperty("outcome").GetString());
        var proven = await JsonAsync(await parent.PostAsync("/api/auth/google/link/password",
            new { linkToken = view.GetProperty("linkToken").GetString(), password = ApiSession.Password }));
        Assert.Equal("Linked", (await JsonAsync(await parent.PostAsync("/api/auth/google/link/confirm",
            new { linkToken = proven.GetProperty("linkToken").GetString() }))).GetProperty("outcome").GetString());
        await parent.RefreshAntiforgeryAsync();

        var status = await JsonAsync(await parent.GetAsync("/api/auth/google"));
        Assert.True(status.GetProperty("canUnlink").GetBoolean());
        Assert.Equal(HttpStatusCode.NoContent, (await parent.SendAsync(HttpMethod.Delete, "/api/auth/google")).StatusCode);
        Assert.False((await JsonAsync(await parent.GetAsync("/api/auth/google"))).GetProperty("linked").GetBoolean());
        // The session survives unlinking, and Google no longer reaches the account.
        Assert.Equal(HttpStatusCode.OK, (await parent.GetAsync("/api/me")).StatusCode);
        // That Google account no longer reaches this parent: signing in with it starts a separate account instead.
        using var later = await ApiSession.StartAsync(host);
        Assert.Equal("Created", (await SignInAsync(later, google)).GetProperty("outcome").GetString());
        Assert.NotEqual(
            (await JsonAsync(await parent.GetAsync("/api/me"))).GetProperty("id").GetGuid(),
            (await JsonAsync(await later.GetAsync("/api/me"))).GetProperty("id").GetGuid());
    }

    [Fact]
    public async Task A_Google_only_parent_can_unlink_only_after_adding_a_password_and_password_recovery_still_works()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var browser = await ApiSession.StartAsync(host);
        var email = ApiSession.NewEmail();
        google.Next = new Identity("google-sub-only", email);
        await SignInAsync(browser, google);
        await browser.RefreshAntiforgeryAsync();

        Assert.Equal(HttpStatusCode.Conflict, (await browser.SendAsync(HttpMethod.Delete, "/api/auth/google")).StatusCode);
        Assert.True((await JsonAsync(await browser.GetAsync("/api/auth/google"))).GetProperty("linked").GetBoolean());

        // Forgot password still emails a reset link to an account made with Google.
        Assert.Equal(HttpStatusCode.Accepted, (await browser.PostAsync("/api/auth/forgot-password", new { email })).StatusCode);
        Assert.Contains("/reset-password", browser.Emails.LatestLink(email, "Reset").AbsolutePath, StringComparison.Ordinal);

        Assert.Equal(HttpStatusCode.BadRequest, (await browser.PostAsync("/api/auth/password", new { password = "short" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await browser.PostAsync("/api/auth/password", new { password = ApiSession.Password })).StatusCode);
        await browser.RefreshAntiforgeryAsync();
        Assert.Equal(HttpStatusCode.Conflict, (await browser.PostAsync("/api/auth/password", new { password = ApiSession.Password })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await browser.SendAsync(HttpMethod.Delete, "/api/auth/google")).StatusCode);

        using var password = await ApiSession.StartAsync(host);
        Assert.Equal(HttpStatusCode.NoContent, (await password.LoginAsync(email)).StatusCode);
    }

    [Fact]
    public async Task A_Google_account_linked_to_one_parent_cant_be_linked_to_another()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var mom = await ApiSession.StartAsync(host);
        google.Next = new Identity("google-sub-shared", ApiSession.NewEmail());
        await SignInAsync(mom, google);
        using var dad = await ApiSession.SignedInAsync(host);

        var response = await CompleteAsync(dad, google, await StartAsync(dad, "Link"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.False((await JsonAsync(await dad.GetAsync("/api/auth/google"))).GetProperty("linked").GetBoolean());
    }

    [Fact]
    public async Task Signing_in_with_Google_grants_no_integration_and_Calendar_stays_disconnected()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var browser = await ApiSession.StartAsync(host);
        google.Next = new Identity("google-sub-scopes", ApiSession.NewEmail());
        await SignInAsync(browser, google);
        await browser.RefreshAntiforgeryAsync();
        var familyId = await browser.CreateFamilyAsync();

        var calendar = await JsonAsync(await browser.GetAsync($"/api/families/{familyId}/google-calendar"));

        Assert.Equal("NotConnected", calendar.GetProperty("state").GetString());
        // The only token request was for sign-in, and no refresh token was ever asked for.
        Assert.All(google.TokenRequests, form => Assert.Equal("authorization_code", form["grant_type"]));
    }

    [Fact]
    public async Task Revoked_Google_access_never_locks_a_parent_out_or_leaves_anything_to_clean_up()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var parent = await ApiSession.SignedInAsync(host);
        var email = (await JsonAsync(await parent.GetAsync("/api/me"))).GetProperty("email").GetString()!;
        google.Next = new Identity("google-sub-revoked", ApiSession.NewEmail());
        var pending = await JsonAsync(await CompleteAsync(parent, google, await StartAsync(parent, "Link")));
        var proven = await JsonAsync(await parent.PostAsync("/api/auth/google/link/password",
            new { linkToken = pending.GetProperty("linkToken").GetString(), password = ApiSession.Password }));
        await parent.PostAsync("/api/auth/google/link/confirm", new { linkToken = proven.GetProperty("linkToken").GetString() });

        // The parent removes Parenthesis from their Google account: Google refuses the next code.
        using var refused = await ApiSession.StartAsync(host);
        var started = await StartAsync(refused);
        google.ExpectedChallenge = "revoked";
        var response = await refused.PostAsync("/api/auth/google/complete", new { code = FakeGoogle.GoodCode, state = started.State });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await refused.GetAsync("/api/me")).StatusCode);

        // Their password still works, and sign-in keeps no Google token: only sign-in requests were ever made.
        using var password = await ApiSession.StartAsync(host);
        Assert.Equal(HttpStatusCode.NoContent, (await password.LoginAsync(email)).StatusCode);
        Assert.DoesNotContain(google.Requests, r => r.Contains("revoke", StringComparison.Ordinal));
        Assert.All(google.TokenRequests, form => Assert.Equal("authorization_code", form["grant_type"]));

        // Allowing Parenthesis again on Google's page reaches the same account.
        using var again = await ApiSession.StartAsync(host);
        Assert.Equal("SignedIn", (await SignInAsync(again, google)).GetProperty("outcome").GetString());
        Assert.Equal(email, (await JsonAsync(await again.GetAsync("/api/me"))).GetProperty("email").GetString());
    }

    [Fact]
    public async Task When_Google_cant_be_reached_nothing_changes()
    {
        var google = new FakeGoogle { Down = true };
        using var host = Host(google);
        using var browser = await ApiSession.StartAsync(host);
        google.Next = new Identity("google-sub-down", ApiSession.NewEmail());

        var response = await CompleteAsync(browser, google, await StartAsync(browser));

        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/me")).StatusCode);
    }

    [Fact]
    public async Task A_new_Google_account_records_the_exact_terms_version_with_the_server_time()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var browser = await ApiSession.StartAsync(host);
        google.Next = new Identity("google-sub-terms-agreed", ApiSession.NewEmail());
        var before = DateTimeOffset.UtcNow;

        Assert.Equal("Created", (await SignInAsync(browser, google)).GetProperty("outcome").GetString());

        var id = (await JsonAsync(await browser.GetAsync("/api/me"))).GetProperty("id").GetGuid();
        Assert.Equal(ApiSession.TermsVersion, await TermsVersionsAsync(id));
        var acceptedAt = await api.QueryScalarAsync<DateTime>(
            "SELECT accepted_at FROM identity.terms_acceptances WHERE user_id = @id", ("id", id));
        Assert.InRange(new DateTimeOffset(acceptedAt, TimeSpan.Zero), before.AddSeconds(-5), DateTimeOffset.UtcNow.AddSeconds(5));
    }

    [Fact]
    public async Task Continue_with_Google_without_agreeing_makes_no_account_until_the_person_agrees()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var browser = await ApiSession.StartAsync(host);
        var email = ApiSession.NewEmail();
        google.Next = new Identity("google-sub-terms-needed", email, Name: "Sam Rivera");

        // As from the sign-in page, where there's no checkbox.
        var view = await SignInAsync(browser, google, language: "es-419", termsVersion: null);

        Assert.Equal("TermsRequired", view.GetProperty("outcome").GetString());
        Assert.False(view.GetProperty("termsChanged").GetBoolean());
        Assert.Equal(0L, await AccountsWithEmailAsync(email));
        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/me")).StatusCode);
        var token = view.GetProperty("linkToken").GetString();

        // Missing agreement is refused, and still makes nothing.
        var missing = await browser.PostAsync("/api/auth/google/accept-terms", new { linkToken = token });
        Assert.Equal(HttpStatusCode.BadRequest, missing.StatusCode);
        Assert.True((await JsonAsync(missing)).GetProperty("errors").TryGetProperty("terms", out _));
        Assert.Equal(0L, await AccountsWithEmailAsync(email));

        var agreed = await browser.PostAsync("/api/auth/google/accept-terms", new { linkToken = token, termsVersion = ApiSession.TermsVersion });
        Assert.Equal(HttpStatusCode.OK, agreed.StatusCode);
        Assert.Equal("Created", (await JsonAsync(agreed)).GetProperty("outcome").GetString());
        await browser.RefreshAntiforgeryAsync();
        var me = await JsonAsync(await browser.GetAsync("/api/me"));
        Assert.Equal("Sam Rivera", me.GetProperty("displayName").GetString());
        Assert.Equal("es-419", me.GetProperty("language").GetString());
        Assert.Equal(ApiSession.TermsVersion, await TermsVersionsAsync(me.GetProperty("id").GetGuid()));

        // A retry (double tap, or a second tab) signs in to the same account: no second account or record.
        var retry = await browser.PostAsync("/api/auth/google/accept-terms", new { linkToken = token, termsVersion = ApiSession.TermsVersion });
        Assert.Equal("SignedIn", (await JsonAsync(retry)).GetProperty("outcome").GetString());
        Assert.Equal(1L, await AccountsWithEmailAsync(email));
        Assert.Equal(1L, await api.QueryScalarAsync<long>(
            "SELECT count(*) FROM identity.terms_acceptances WHERE user_id = @id", ("id", me.GetProperty("id").GetGuid())));

        // Signing in later with Google needs no agreement again.
        using var later = await ApiSession.StartAsync(host);
        Assert.Equal("SignedIn", (await SignInAsync(later, google, termsVersion: null)).GetProperty("outcome").GetString());
    }

    [Fact]
    public async Task Concurrent_agreements_make_one_Google_account_and_both_sign_in()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var browser = await ApiSession.StartAsync(host);
        var email = ApiSession.NewEmail();
        google.Next = new Identity("google-sub-terms-race", email);
        var token = (await SignInAsync(browser, google, termsVersion: null)).GetProperty("linkToken").GetString();
        var agree = new { linkToken = token, termsVersion = ApiSession.TermsVersion };

        HttpResponseMessage[] responses;
        await using (await SlowAccountCreation.StartAsync(api))
        {
            // A double tap or a second tab: both pass the lookups, and the unique constraint refuses the second account.
            responses = await Task.WhenAll(
                browser.PostAsync("/api/auth/google/accept-terms", agree), browser.PostAsync("/api/auth/google/accept-terms", agree));
        }

        Assert.All(responses, response => Assert.Equal(HttpStatusCode.OK, response.StatusCode));
        var outcomes = new List<string?>();
        foreach (var response in responses)
        {
            outcomes.Add((await JsonAsync(response)).GetProperty("outcome").GetString());
        }

        Assert.Equal(["Created", "SignedIn"], outcomes.Order());
        Assert.Equal(1L, await AccountsWithEmailAsync(email));
        Assert.Equal(1L, await api.QueryScalarAsync<long>(
            "SELECT count(*) FROM identity.user_logins WHERE provider_key = @subject", ("subject", "google-sub-terms-race")));
        Assert.Equal(1L, await api.QueryScalarAsync<long>(
            "SELECT count(*) FROM identity.terms_acceptances a JOIN identity.users u ON u.id = a.user_id WHERE u.normalized_email = upper(@email)",
            ("email", email)));
    }

    [Fact]
    public async Task Terms_that_changed_during_Google_sign_up_must_be_agreed_to_again()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var browser = await ApiSession.StartAsync(host);
        var email = ApiSession.NewEmail();
        google.Next = new Identity("google-sub-terms-stale", email);

        var view = await SignInAsync(browser, google, termsVersion: "2026-01-01");

        Assert.Equal("TermsRequired", view.GetProperty("outcome").GetString());
        Assert.True(view.GetProperty("termsChanged").GetBoolean());
        Assert.Equal(0L, await AccountsWithEmailAsync(email));

        var stale = await browser.PostAsync(
            "/api/auth/google/accept-terms", new { linkToken = view.GetProperty("linkToken").GetString(), termsVersion = "2026-01-01" });
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        var problem = await JsonAsync(stale);
        Assert.Equal("terms-changed", problem.GetProperty("reason").GetString());
        Assert.Equal(ApiSession.TermsVersion, problem.GetProperty("termsVersion").GetString());
        Assert.Equal(0L, await AccountsWithEmailAsync(email));
    }

    [Fact]
    public async Task The_terms_step_belongs_to_the_browser_that_signed_in_with_Google()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var browser = await ApiSession.StartAsync(host);
        using var stranger = await ApiSession.StartAsync(host);
        var email = ApiSession.NewEmail();
        google.Next = new Identity("google-sub-terms-bound", email);
        var token = (await SignInAsync(browser, google, termsVersion: null)).GetProperty("linkToken").GetString();

        var stolen = await stranger.PostAsync("/api/auth/google/accept-terms", new { linkToken = token, termsVersion = ApiSession.TermsVersion });

        Assert.Equal(HttpStatusCode.BadRequest, stolen.StatusCode);
        Assert.Equal(0L, await AccountsWithEmailAsync(email));
    }

    [Fact]
    public async Task A_Google_account_is_not_kept_when_its_terms_acceptance_cannot_be_saved()
    {
        var google = new FakeGoogle();
        using var host = Host(google);
        using var browser = await ApiSession.StartAsync(host);
        var email = ApiSession.NewEmail();
        google.Next = new Identity("google-sub-terms-fails", email);

        await using (await TermsAcceptanceFailure.StartAsync(api))
        {
            var response = await CompleteAsync(browser, google, await StartAsync(browser));
            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        }

        Assert.Equal(0L, await AccountsWithEmailAsync(email));
        Assert.Equal(0L, await api.QueryScalarAsync<long>(
            "SELECT count(*) FROM identity.user_logins WHERE provider_key = @subject", ("subject", "google-sub-terms-fails")));
        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/me")).StatusCode);

        // Trying again once saving works makes the account, with its acceptance.
        using var again = await ApiSession.StartAsync(host);
        Assert.Equal("Created", (await SignInAsync(again, google)).GetProperty("outcome").GetString());
        Assert.Equal(1L, await AccountsWithEmailAsync(email));
    }

    private async Task<long> AccountsWithEmailAsync(string email) =>
        await api.QueryScalarAsync<long>("SELECT count(*) FROM identity.users WHERE normalized_email = upper(@email)", ("email", email));

    private async Task<string?> TermsVersionsAsync(Guid userId) =>
        await api.QueryScalarAsync<string>(
            "SELECT string_agg(terms_version, ',') FROM identity.terms_acceptances WHERE user_id = @id", ("id", userId));

    /// <summary>"Continue with Google" from the sign-up page, with the Terms of Service box ticked (#878).</summary>
    private static async Task<JsonElement> SignInAsync(
        ApiSession browser, FakeGoogle google, string? language = null, string? termsVersion = ApiSession.TermsVersion)
    {
        var response = await CompleteAsync(browser, google, await StartAsync(browser, "SignIn", language, termsVersion));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var view = await JsonAsync(response);
        if (view.GetProperty("outcome").GetString() is "SignedIn" or "Created")
        {
            await browser.RefreshAntiforgeryAsync();
        }

        return view;
    }

    private static async Task<Started> StartAsync(
        ApiSession browser, string intent = "SignIn", string? language = null, string? termsVersion = ApiSession.TermsVersion)
    {
        var response = await browser.PostAsync("/api/auth/google/start", new { intent, language, termsVersion });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var query = QueryHelpers.ParseQuery(new Uri((await JsonAsync(response)).GetProperty("url").GetString()!).Query);
        return new Started(query["state"].ToString(), query["nonce"].ToString(), query["code_challenge"].ToString());
    }

    private static Task<HttpResponseMessage> CompleteAsync(ApiSession browser, FakeGoogle google, Started started)
    {
        google.ExpectedChallenge = started.Challenge;
        google.Nonce = google.NonceOverride ?? started.Nonce;
        return browser.PostAsync("/api/auth/google/complete", new { code = FakeGoogle.GoodCode, state = started.State });
    }

    private WebApplicationFactory<Program> Host(FakeGoogle google, bool configured = true) =>
        api.WithWebHostBuilder(builder =>
        {
            if (configured)
            {
                builder.UseSetting("GoogleSignIn:ClientId", ClientId);
                builder.UseSetting("GoogleSignIn:ClientSecret", ClientSecret);
            }

            builder.ConfigureServices(services => services.Configure<HttpClientFactoryOptions>(
                "google-sign-in", options => options.HttpMessageHandlerBuilderActions.Add(b => b.PrimaryHandler = google)));
        });

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);

    private sealed record Started(string State, string Nonce, string Challenge);

    private sealed record Identity(string Subject, string Email, bool Verified = true, string? Name = null);

    /// <summary>Google's token and signing-key endpoints. Issues ID tokens for <see cref="Next"/>, signed by a test key.</summary>
    private sealed class FakeGoogle : HttpMessageHandler
    {
        public const string GoodCode = "good-code";
        private static readonly RSA _key = RSA.Create(2048);
        private static readonly RSA _stranger = RSA.Create(2048);

        public List<string> Requests { get; } = [];

        public List<Dictionary<string, string>> TokenRequests { get; } = [];

        public Identity? Next { get; set; }

        public string? ExpectedChallenge { get; set; }

        public string? Nonce { get; set; }

        /// <summary>A nonce to put in the token instead of the one the sign-in asked for.</summary>
        public string? NonceOverride { get; set; }

        public string Audience { get; set; } = ClientId;

        public string Issuer { get; set; } = "https://accounts.google.com";

        public TimeSpan Lifetime { get; set; } = TimeSpan.FromMinutes(5);

        public bool SignWithStrangerKey { get; set; }

        public bool Down { get; set; }

        public void Reset()
        {
            (Audience, Issuer, Lifetime, SignWithStrangerKey, NonceOverride) = (ClientId, "https://accounts.google.com", TimeSpan.FromMinutes(5), false, null);
            Next = new Identity("google-sub-" + Guid.NewGuid().ToString("N"), ApiSession.NewEmail());
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(request.RequestUri!.ToString());
            if (Down)
            {
                return new HttpResponseMessage(HttpStatusCode.ServiceUnavailable);
            }

            if (request.RequestUri!.AbsolutePath == "/oauth2/v3/certs")
            {
                var jwk = JsonWebKeyConverter.ConvertFromRSASecurityKey(new RsaSecurityKey(_key.ExportParameters(false)) { KeyId = "test-key" });
                return Json(new JsonObject
                {
                    ["keys"] = new JsonArray(new JsonObject { ["kty"] = "RSA", ["kid"] = "test-key", ["use"] = "sig", ["alg"] = "RS256", ["n"] = jwk.N, ["e"] = jwk.E }),
                });
            }

            var form = (await request.Content!.ReadAsStringAsync(cancellationToken))
                .Split('&').Select(p => p.Split('=', 2)).ToDictionary(p => Uri.UnescapeDataString(p[0]), p => Uri.UnescapeDataString(p[1].Replace('+', ' ')));
            TokenRequests.Add(form);
            var challenge = WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.ASCII.GetBytes(form["code_verifier"])));
            if (form["code"] != GoodCode || challenge != ExpectedChallenge || form["client_secret"] != ClientSecret || Next is null)
            {
                return new HttpResponseMessage(HttpStatusCode.BadRequest);
            }

            var now = DateTime.UtcNow;
            var key = new RsaSecurityKey((SignWithStrangerKey ? _stranger : _key).ExportParameters(true)) { KeyId = "test-key" };
            var claims = new Dictionary<string, object>
            {
                ["sub"] = Next.Subject,
                ["email"] = Next.Email,
                ["email_verified"] = Next.Verified,
                ["nonce"] = Nonce ?? "",
            };
            if (Next.Name is { } name)
            {
                claims["name"] = name;
            }

            var idToken = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
            {
                Issuer = Issuer,
                Audience = Audience,
                // An expired token was issued well before it expired.
                IssuedAt = now.Add(Lifetime < TimeSpan.Zero ? Lifetime : TimeSpan.Zero).AddMinutes(-10),
                NotBefore = now.Add(Lifetime < TimeSpan.Zero ? Lifetime : TimeSpan.Zero).AddMinutes(-10),
                Expires = now.Add(Lifetime),
                Claims = claims,
                SigningCredentials = new SigningCredentials(key, SecurityAlgorithms.RsaSha256),
            });
            return Json(new JsonObject { ["access_token"] = "sign-in-access", ["expires_in"] = 3599, ["id_token"] = idToken, ["scope"] = "openid email profile" });
        }

        private static HttpResponseMessage Json(JsonNode body) =>
            new(HttpStatusCode.OK) { Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json") };
    }
}
