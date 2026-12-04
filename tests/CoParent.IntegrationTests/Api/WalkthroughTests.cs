using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace CoParent.IntegrationTests.Api;

/// <summary>
/// The first-sign-in website walkthrough (#817) is remembered on the parent's account, not in a browser, so finishing or
/// skipping it on one device keeps it dismissed on every other. Synthetic data only.
/// </summary>
[Collection(ApiCollectionDefinition.Name)]
public sealed class WalkthroughTests(ApiFactory api) : IAsyncLifetime
{
    public async ValueTask InitializeAsync() => await api.ResetDatabaseAsync();

    public ValueTask DisposeAsync() => ValueTask.CompletedTask;

    [Fact]
    public async Task A_new_parent_hasnt_seen_it_and_skipping_on_one_device_dismisses_it_on_every_other()
    {
        var email = ApiSession.NewEmail();
        using var phone = await ApiSession.SignedInAsync(api, email: email);
        Assert.Equal(JsonValueKind.Null, (await MeAsync(phone)).GetProperty("walkthrough").ValueKind);

        var skipped = await phone.SendAsync(HttpMethod.Put, "/api/me/walkthrough", new { outcome = "Skipped" });
        Assert.Equal(HttpStatusCode.OK, skipped.StatusCode);
        Assert.Equal("Skipped", (await Json(skipped)).GetProperty("walkthrough").GetString());

        // Another device, a later sign-in: still dismissed.
        using var laptop = await ApiSession.StartAsync(api);
        Assert.Equal(HttpStatusCode.NoContent, (await laptop.LoginAsync(email)).StatusCode);
        Assert.Equal("Skipped", (await MeAsync(laptop)).GetProperty("walkthrough").GetString());

        // Replaying from Help and finishing records the new outcome; the language choice is untouched.
        await laptop.SendAsync(HttpMethod.Put, "/api/me/language", new { language = "es-419" });
        Assert.Equal(HttpStatusCode.OK, (await laptop.SendAsync(HttpMethod.Put, "/api/me/walkthrough", new { outcome = "Completed" })).StatusCode);
        var me = await MeAsync(phone);
        Assert.Equal("Completed", me.GetProperty("walkthrough").GetString());
        Assert.Equal("es-419", me.GetProperty("language").GetString());
    }

    [Fact]
    public async Task Only_a_signed_in_parent_can_record_it_and_only_as_completed_or_skipped()
    {
        using var anonymous = await ApiSession.StartAsync(api);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.SendAsync(HttpMethod.Put, "/api/me/walkthrough", new { outcome = "Completed" })).StatusCode);

        using var parent = await ApiSession.SignedInAsync(api);
        Assert.Equal(HttpStatusCode.BadRequest, (await parent.SendAsync(HttpMethod.Put, "/api/me/walkthrough", new { outcome = "Started" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await parent.SendAsync(HttpMethod.Put, "/api/me/walkthrough", new { outcome = (string?)null })).StatusCode);
        Assert.Equal(JsonValueKind.Null, (await MeAsync(parent)).GetProperty("walkthrough").ValueKind);
    }

    private static async Task<JsonElement> MeAsync(ApiSession session) => await Json(await session.GetAsync("/api/me"));

    private static async Task<JsonElement> Json(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);
}
