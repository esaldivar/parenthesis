using CoParent.Modules.Identity.Domain;
using Microsoft.AspNetCore.Identity;

namespace CoParent.Modules.Identity.Endpoints;

/// <summary>
/// Whether a parent has finished or skipped the first-sign-in website walkthrough (#817). Kept on the account, not in a
/// browser, so it stays dismissed on every device and app they sign in to. Like <see cref="UserLanguage"/>, it uses the
/// Identity user-token table, so no schema migration is needed, and it goes with the account when it's deleted.
/// </summary>
internal static class UserWalkthrough
{
    internal const string TokenName = "website-walkthrough";

    public const string Completed = "Completed";
    public const string Skipped = "Skipped";

    public static bool IsOutcome(string? outcome) => outcome is Completed or Skipped;

    /// <summary>"Completed" or "Skipped" once the parent has seen the tour; null until then.</summary>
    public static async Task<string?> GetAsync(UserManager<AppUser> users, AppUser user)
    {
        var value = await users.GetAuthenticationTokenAsync(user, UserLanguage.Provider, TokenName);
        return IsOutcome(value) ? value : null;
    }

    public static Task<IdentityResult> SetAsync(UserManager<AppUser> users, AppUser user, string outcome) =>
        users.SetAuthenticationTokenAsync(user, UserLanguage.Provider, TokenName, outcome);
}
