using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using CoParent.Modules.Approvals.Contracts;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;

namespace CoParent.IntegrationTests.Api;

/// <summary>
/// Maybe with a decision deadline (#757). The deciding parent answers Maybe with a reason and a deadline in the future
/// and before the event starts; both calendars show it as tentative; the requester is told; the answering parent is
/// reminded once, 24 hours before the deadline; and unanswered by then it expires on the server, with no client, as
/// "Expired — not confirmed", never changing confirmed parenting time.
/// </summary>
[Collection(ApiCollectionDefinition.Name)]
public sealed class MaybeResponseTests(ApiFactory api) : IAsyncLifetime
{
    // Always ahead of the real clock.
    private static readonly DateTimeOffset _start = new(DateTime.UtcNow.Date.AddDays(14).AddHours(17), TimeSpan.Zero);

    public async ValueTask InitializeAsync() => await api.ResetDatabaseAsync();

    public ValueTask DisposeAsync()
    {
        api.Clock.Reset();
        return ValueTask.CompletedTask;
    }

    private IRequestExpiry Expiry => api.Services.GetRequiredService<IRequestExpiry>();

    [Fact]
    public async Task Maybe_needs_a_reason_and_a_deadline_in_the_future_before_the_event_starts()
    {
        using var f = await FamilyAsync();
        var dinner = await DinnerAsync(f);
        var now = DateTimeOffset.UtcNow;

        Assert.Equal(HttpStatusCode.BadRequest, (await Maybe(f.Mom, f, dinner, reason: " ", deadline: _start.AddDays(-2))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Maybe(f.Mom, f, dinner, reason: new string('x', 501), deadline: _start.AddDays(-2))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Maybe(f.Mom, f, dinner, reason: "Work", deadline: null)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Maybe(f.Mom, f, dinner, reason: "Work", deadline: now.AddMinutes(-5))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Maybe(f.Mom, f, dinner, reason: "Work", deadline: _start)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Maybe(f.Mom, f, dinner, reason: "Work", deadline: _start.AddHours(1))).StatusCode);
        // The requester has already answered by proposing.
        Assert.Equal(HttpStatusCode.Conflict, (await Maybe(f.Dad, f, dinner, reason: "Work", deadline: _start.AddDays(-2))).StatusCode);

        var pending = Assert.Single(await InboxAsync(f.Mom, f));
        Assert.Equal(JsonValueKind.Null, pending.GetProperty("maybe").ValueKind);
        Assert.True(pending.GetProperty("canMaybe").GetBoolean());
        Assert.Equal(_start, pending.GetProperty("maybeDeadlineLimit").GetDateTimeOffset());
        Assert.False(Assert.Single(await InboxAsync(f.Dad, f)).GetProperty("canMaybe").GetBoolean());
    }

    [Fact]
    public async Task A_Maybe_shows_as_tentative_on_both_calendars_and_tells_the_requester_once()
    {
        using var f = await FamilyAsync();
        var dinner = await DinnerAsync(f);
        var deadline = _start.AddDays(-2);

        var answered = await Maybe(f.Mom, f, dinner, "I may be working that evening.", deadline);
        var again = await Maybe(f.Mom, f, dinner, "Still not sure.", deadline.AddHours(1));

        Assert.Equal(HttpStatusCode.OK, answered.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        foreach (var parent in new[] { f.Dad, f.Mom })
        {
            var shown = Assert.Single(await RangeAsync(parent, f));
            Assert.Equal("PendingApproval", shown.GetProperty("status").GetString());
            Assert.Equal("I may be working that evening.", shown.GetProperty("maybe").GetProperty("reason").GetString());
            Assert.Equal(deadline, shown.GetProperty("maybe").GetProperty("deadline").GetDateTimeOffset());
            var request = Assert.Single(await InboxAsync(parent, f));
            Assert.Equal("Pending", request.GetProperty("status").GetString());
            Assert.Equal(f.MomMembershipId, request.GetProperty("maybe").GetProperty("membershipId").GetGuid());
            Assert.True(request.GetProperty("maybe").GetProperty("reminderDue").GetBoolean());
            Assert.False(request.GetProperty("canMaybe").GetBoolean());
        }

        Assert.Equal(["Maybe"], await NoticesAsync(f.Dad, f));
        Assert.Empty(await NoticesAsync(f.Mom, f));
        // Not on the schedule yet: a Maybe isn't a yes.
        Assert.Empty(await RangeAsync(f.Dad, f, status: "Confirmed"));
    }

    [Theory]
    [InlineData("approve", "Confirmed", "MaybeAccepted")]
    [InlineData("reject", "Rejected", "MaybeDeclined")]
    public async Task Accepting_or_declining_before_the_deadline_decides_it_and_tells_the_requester(string action, string status, string notice)
    {
        using var f = await FamilyAsync();
        var dinner = await DinnerAsync(f);
        await Maybe(f.Mom, f, dinner, "I may be working.", _start.AddDays(-2));

        Assert.Equal(HttpStatusCode.OK, (await Decide(f.Mom, f, dinner, action)).StatusCode);

        var shown = Assert.Single(await RangeAsync(f.Dad, f));
        Assert.Equal(status, shown.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, shown.GetProperty("maybe").ValueKind);
        Assert.False(shown.GetProperty("expiredUnconfirmed").GetBoolean());
        Assert.Equal([notice, "Maybe"], await NoticesAsync(f.Dad, f));
        // The decision is recorded as a decision, so the history can tell it from an expiry.
        var decided = Assert.Single(await InboxAsync(f.Dad, f, history: true));
        Assert.Equal(action == "approve" ? "Approved" : "Rejected", decided.GetProperty("status").GetString());
        Assert.Single(decided.GetProperty("decisions").EnumerateArray());
        Assert.Equal("I may be working.", decided.GetProperty("maybe").GetProperty("reason").GetString());
        Assert.Empty(await NoticesAsync(f.Mom, f));
    }

    [Fact]
    public async Task The_answering_parent_is_reminded_once_24_hours_before_the_deadline()
    {
        using var f = await FamilyAsync();
        var dinner = await DinnerAsync(f);
        var deadline = _start.AddDays(-3);
        await Maybe(f.Mom, f, dinner, "I may be working.", deadline);
        var ct = TestContext.Current.CancellationToken;

        var early = await Expiry.RemindAsync(deadline.AddHours(-25), ct);
        var due = await Expiry.RemindAsync(deadline.AddHours(-24), ct);
        var later = await Expiry.RemindAsync(deadline.AddHours(-23), ct);

        Assert.Equal((0, 1, 0), (early, due, later));
        Assert.Equal(["MaybeReminder"], await NoticesAsync(f.Mom, f));
        Assert.Equal(["Maybe"], await NoticesAsync(f.Dad, f));
    }

    [Fact]
    public async Task No_reminder_when_the_deadline_is_closer_than_24_hours()
    {
        using var f = await FamilyAsync();
        var dinner = await DinnerAsync(f);
        var deadline = DateTimeOffset.UtcNow.AddHours(6);
        await Maybe(f.Mom, f, dinner, "Checking with work.", deadline);

        var reminded = await Expiry.RemindAsync(deadline.AddMinutes(-1), TestContext.Current.CancellationToken);

        Assert.Equal(0, reminded);
        Assert.False(Assert.Single(await InboxAsync(f.Mom, f)).GetProperty("maybe").GetProperty("reminderDue").GetBoolean());
        Assert.Empty(await NoticesAsync(f.Mom, f));
    }

    [Fact]
    public async Task Unanswered_by_the_deadline_it_expires_on_the_server_and_both_parents_are_told_once()
    {
        using var f = await FamilyAsync();
        var dinner = await DinnerAsync(f);
        var deadline = _start.AddDays(-2);
        await Maybe(f.Mom, f, dinner, "I may be working.", deadline);
        var ct = TestContext.Current.CancellationToken;

        var before = await Expiry.ExpireAsync(deadline.AddMinutes(-1), ct);
        // Past the deadline, an answer is refused at once, even before the server's check runs.
        api.Clock.SetUtcNow(deadline.AddMinutes(1));
        var late = await Decide(f.Mom, f, dinner, "approve");
        var lateMaybe = await Maybe(f.Mom, f, dinner, "Still checking.", deadline.AddHours(2));
        api.Clock.Reset();
        var expired = await Expiry.ExpireAsync(deadline.AddMinutes(1), ct);
        var twice = await Expiry.ExpireAsync(deadline.AddMinutes(2), ct);

        Assert.Equal((0, 1, 0), (before, expired, twice));
        Assert.Equal(HttpStatusCode.Conflict, late.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, lateMaybe.StatusCode);
        foreach (var parent in new[] { f.Dad, f.Mom })
        {
            var shown = Assert.Single(await RangeAsync(parent, f));
            Assert.Equal("Rejected", shown.GetProperty("status").GetString());
            Assert.True(shown.GetProperty("expiredUnconfirmed").GetBoolean());
            Assert.Equal(JsonValueKind.Null, shown.GetProperty("maybe").ValueKind);
            Assert.Single(await NoticesAsync(parent, f), "MaybeExpired");
            // Expired, not declined: the history has no decision for it.
            var history = Assert.Single(await InboxAsync(parent, f, history: true));
            Assert.Equal("Expired", history.GetProperty("status").GetString());
            Assert.Empty(history.GetProperty("decisions").EnumerateArray());
        }

        // It's history now: nothing waits, and each parent can remove it from their own calendar.
        Assert.Empty(await InboxAsync(f.Mom, f));
        var id = dinner.GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.NoContent, (await f.Dad.PostAsync($"{Events(f)}/{id}/dismiss")).StatusCode);
        Assert.Empty(await RangeAsync(f.Dad, f));
        Assert.Single(await RangeAsync(f.Mom, f));
        Assert.Equal(HttpStatusCode.Conflict, (await Decide(f.Mom, f, dinner, "approve")).StatusCode);
    }

    [Fact]
    public async Task A_Maybe_on_a_swap_that_expires_leaves_the_confirmed_parenting_time_exactly_as_it_was()
    {
        using var f = await FamilyAsync();
        var weekend = await JsonAsync(await f.Dad.PostAsync(Events(f), ParentingTime(f, _start)));
        await Decide(f.Mom, f, weekend, "approve");
        var id = weekend.GetProperty("id").GetGuid();
        var swap = await JsonAsync(await f.Dad.PostAsync($"{Events(f)}/{id}/swap", new { startsAt = _start.AddDays(7), endsAt = _start.AddDays(9), allDay = true }));

        // Before the earlier of the current and the proposed start.
        Assert.Equal(HttpStatusCode.BadRequest, (await Maybe(f.Mom, f, swap, "Travel", _start.AddHours(1))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Maybe(f.Mom, f, swap, "I may be travelling.", _start.AddDays(-1))).StatusCode);
        Assert.Equal(1, await Expiry.ExpireAsync(_start.AddDays(-1).AddMinutes(1), TestContext.Current.CancellationToken));

        var shown = Assert.Single(await RangeAsync(f.Mom, f));
        Assert.Equal("Confirmed", shown.GetProperty("status").GetString());
        Assert.Equal("None", shown.GetProperty("pendingChange").GetString());
        Assert.Equal(_start, shown.GetProperty("startsAt").GetDateTimeOffset());
        Assert.Equal(_start.AddDays(2), shown.GetProperty("endsAt").GetDateTimeOffset());
        Assert.Equal(f.DadMembershipId, shown.GetProperty("caregiverMembershipId").GetGuid());
        Assert.False(shown.GetProperty("expiredUnconfirmed").GetBoolean());
        Assert.Equal(JsonValueKind.Null, shown.GetProperty("maybe").ValueKind);
    }

    [Fact]
    public async Task Maybe_isnt_offered_for_cancellations_repeating_schedules_or_children()
    {
        using var f = await FamilyAsync();
        var weekend = await JsonAsync(await f.Dad.PostAsync(Events(f), ParentingTime(f, _start)));
        await Decide(f.Mom, f, weekend, "approve");
        var cancel = await JsonAsync(await f.Dad.SendAsync(HttpMethod.Delete, $"{Events(f)}/{weekend.GetProperty("id").GetGuid()}"));
        var series = await JsonAsync(await f.Dad.PostAsync(Events(f), new
        {
            category = "ParentingTime",
            title = "Weekends with Dad",
            startsAt = _start.AddDays(21),
            endsAt = _start.AddDays(22),
            allDay = true,
            childIds = new[] { f.KaiId },
            caregiverMembershipId = f.DadMembershipId,
            repeat = new { days = new[] { _start.AddDays(21).DayOfWeek }, count = 3 },
        }));
        var child = await JsonAsync(await f.Dad.PostAsync($"/api/families/{f.FamilyId}/children", new { firstName = "Aurora" }));

        foreach (var request in new[] { cancel, series, child })
        {
            Assert.Equal(HttpStatusCode.Conflict, (await Maybe(f.Mom, f, request, "Not sure", _start.AddDays(-1))).StatusCode);
        }

        Assert.All(await InboxAsync(f.Mom, f), r => Assert.False(r.GetProperty("canMaybe").GetBoolean()));
    }

    [Fact]
    public async Task The_inbox_gives_each_waiting_request_its_own_Maybe_limit()
    {
        using var f = await FamilyAsync();
        var weekend = await JsonAsync(await f.Dad.PostAsync(Events(f), ParentingTime(f, _start)));
        await Decide(f.Mom, f, weekend, "approve");
        var swap = await JsonAsync(await f.Dad.PostAsync(
            $"{Events(f)}/{weekend.GetProperty("id").GetGuid()}/swap", new { startsAt = _start.AddDays(-2), endsAt = _start, allDay = true }));
        var dinner = await DinnerAsync(f);
        var lunch = await JsonAsync(await f.Dad.PostAsync(Events(f), Dinner(_start.AddDays(3))));
        var series = await JsonAsync(await f.Dad.PostAsync(Events(f), new
        {
            category = "ParentingTime",
            title = "Weekends with Dad",
            startsAt = _start.AddDays(21),
            endsAt = _start.AddDays(22),
            allDay = true,
            childIds = new[] { f.KaiId },
            caregiverMembershipId = f.DadMembershipId,
            repeat = new { days = new[] { _start.AddDays(21).DayOfWeek }, count = 3 },
        }));

        var inbox = (await InboxAsync(f.Mom, f)).ToDictionary(r => r.GetProperty("id").GetGuid());
        DateTimeOffset? Limit(JsonElement created) =>
            inbox[created.GetProperty("changeRequestId").GetGuid()].GetProperty("maybeDeadlineLimit") is { ValueKind: JsonValueKind.String } limit
                ? limit.GetDateTimeOffset()
                : null;

        // A swap is limited by the earlier of its current and proposed starts; each family event by its own start.
        Assert.Equal(_start.AddDays(-2), Limit(swap));
        Assert.Equal(_start, Limit(dinner));
        Assert.Equal(_start.AddDays(3), Limit(lunch));
        Assert.Null(Limit(series));
        Assert.Equal(3, inbox.Values.Count(r => r.GetProperty("canMaybe").GetBoolean()));
    }

    [Fact]
    public async Task A_14_day_old_request_with_a_Maybe_waits_for_its_own_deadline()
    {
        using var f = await FamilyAsync();
        var later = _start.AddDays(30);
        var dinner = await JsonAsync(await f.Dad.PostAsync(Events(f), Dinner(later)));
        var deadline = later.AddDays(-5);
        await Maybe(f.Mom, f, dinner, "Waiting on my schedule.", deadline);

        Assert.Equal(0, await Expiry.ExpireAsync(DateTimeOffset.UtcNow.AddDays(15), TestContext.Current.CancellationToken));
        Assert.Equal(1, await Expiry.ExpireAsync(deadline.AddMinutes(1), TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task A_child_never_sees_a_Maybe_and_cant_answer_one()
    {
        using var f = await FamilyAsync();
        var weekend = await JsonAsync(await f.Dad.PostAsync(Events(f), ParentingTime(f, _start)));
        await Decide(f.Mom, f, weekend, "approve");
        var swap = await JsonAsync(await f.Dad.PostAsync(
            $"{Events(f)}/{weekend.GetProperty("id").GetGuid()}/swap", new { startsAt = _start.AddDays(7), endsAt = _start.AddDays(9), allDay = true }));
        await Maybe(f.Mom, f, swap, "I may be travelling.", _start.AddDays(-1));
        using var kai = await KaiSignedInAsync(f);

        var shown = Assert.Single(await RangeAsync(kai, f));
        Assert.Equal(JsonValueKind.Null, shown.GetProperty("maybe").ValueKind);
        Assert.Equal("None", shown.GetProperty("pendingChange").GetString());
        Assert.Equal(HttpStatusCode.Forbidden, (await Maybe(kai, f, swap, "No", _start.AddDays(-1))).StatusCode);
    }

    private static object Dinner(DateTimeOffset start) => new
    {
        category = "Joint",
        title = "Saturday dinner",
        startsAt = start,
        endsAt = start.AddHours(2),
    };

    private static async Task<JsonElement> DinnerAsync(Family f)
    {
        var dinner = await JsonAsync(await f.Dad.PostAsync(Events(f), Dinner(_start)));
        Assert.Equal("PendingApproval", dinner.GetProperty("status").GetString());
        return dinner;
    }

    private static object ParentingTime(Family f, DateTimeOffset start) => new
    {
        category = "ParentingTime",
        title = "Time with Dad",
        startsAt = start,
        endsAt = start.AddDays(2),
        allDay = true,
        childIds = new[] { f.KaiId },
        caregiverMembershipId = f.DadMembershipId,
    };

    private static Task<HttpResponseMessage> Maybe(ApiSession session, Family f, JsonElement created, string? reason, DateTimeOffset? deadline) =>
        session.PostAsync(
            $"/api/families/{f.FamilyId}/approvals/{created.GetProperty("changeRequestId").GetGuid()}/maybe",
            new { reason, deadline });

    private static Task<HttpResponseMessage> Decide(ApiSession session, Family f, JsonElement created, string action) =>
        session.PostAsync($"/api/families/{f.FamilyId}/approvals/{created.GetProperty("changeRequestId").GetGuid()}/{action}");

    private static string Events(Family f) => $"/api/families/{f.FamilyId}/calendar/events";

    private static string Q(DateTimeOffset value) => Uri.EscapeDataString(value.ToString("O"));

    private static async Task<List<JsonElement>> RangeAsync(ApiSession session, Family f, string? status = null) =>
        (await JsonAsync(await session.GetAsync($"{Events(f)}?from={Q(_start.AddDays(-7))}&to={Q(_start.AddDays(14))}")))
            .EnumerateArray()
            .Where(e => status is null || e.GetProperty("status").GetString() == status)
            .ToList();

    private static async Task<List<JsonElement>> InboxAsync(ApiSession session, Family f, bool history = false) =>
        (await JsonAsync(await session.GetAsync($"/api/families/{f.FamilyId}/approvals{(history ? "?view=history" : "")}")))
            .EnumerateArray()
            .Where(r => r.GetProperty("type").GetString() != "ChildCreate")
            .ToList();

    /// <summary>The parent's notice kinds, newest first.</summary>
    private static async Task<List<string>> NoticesAsync(ApiSession session, Family f) =>
        (await JsonAsync(await session.GetAsync($"/api/families/{f.FamilyId}/notifications")))
            .GetProperty("items")
            .EnumerateArray()
            .Select(n => n.GetProperty("kind").GetString()!)
            .Where(k => k.StartsWith("Maybe", StringComparison.Ordinal))
            .ToList();

    private async Task<ApiSession> KaiSignedInAsync(Family f)
    {
        await f.Dad.SendAsync(HttpMethod.Put, $"/api/families/{f.FamilyId}/children/{f.KaiId}/pin", new { pin = "2580" });
        var code = (await JsonAsync(await f.Dad.PostAsync($"/api/families/{f.FamilyId}/children/{f.KaiId}/pairing-code")))
            .GetProperty("code").GetString();
        var tablet = await ApiSession.StartAsync(api);
        await tablet.PostAsync("/api/device/pair", new { code, deviceName = "Kai's tablet" });
        await tablet.RefreshAntiforgeryAsync();
        Assert.Equal(HttpStatusCode.NoContent, (await tablet.PostAsync("/api/device/child-session", new { childId = f.KaiId, pin = "2580" })).StatusCode);
        await tablet.RefreshAntiforgeryAsync();
        return tablet;
    }

    /// <summary>Dad and Mom; Kai approved by both.</summary>
    private async Task<Family> FamilyAsync()
    {
        var momEmail = ApiSession.NewEmail();
        var dad = await ApiSession.SignedInAsync(api, displayName: "Dad");
        var familyId = await dad.CreateFamilyAsync("Rivera Family");
        var kai = await JsonAsync(await dad.PostAsync($"/api/families/{familyId}/children", new { firstName = "Kai" }));
        await dad.PostAsync($"/api/families/{familyId}/invitations", new { email = momEmail });
        var token = QueryHelpers.ParseQuery(dad.Emails.LatestLink(momEmail, "invited").Query)["token"].ToString();
        var mom = await ApiSession.SignedInAsync(api, displayName: "Mom", email: momEmail);
        await mom.PostAsync("/api/invitations/accept", new { token });
        await mom.PostAsync($"/api/families/{familyId}/approvals/{kai.GetProperty("changeRequestId").GetGuid()}/approve");

        var members = (await JsonAsync(await dad.GetAsync($"/api/families/{familyId}"))).GetProperty("members").EnumerateArray().ToList();
        var dadMembership = members.Single(m => m.GetProperty("displayName").GetString() == "Dad").GetProperty("membershipId").GetGuid();
        var momMembership = members.Single(m => m.GetProperty("displayName").GetString() == "Mom").GetProperty("membershipId").GetGuid();
        return new Family(dad, mom, familyId, kai.GetProperty("id").GetGuid(), dadMembership, momMembership);
    }

    private sealed record Family(ApiSession Dad, ApiSession Mom, Guid FamilyId, Guid KaiId, Guid DadMembershipId, Guid MomMembershipId)
        : IDisposable
    {
        public void Dispose()
        {
            Dad.Dispose();
            Mom.Dispose();
        }
    }

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);
}
