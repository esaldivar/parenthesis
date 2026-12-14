namespace CoParent.Modules.Identity.Domain;

/// <summary>
/// The Terms of Service version a new account must agree to (#878). The public page is <c>/terms</c> (#803). Change this
/// in the same pull request that changes the page's wording: a sign-up that agreed to the old version is then asked to
/// review and agree again. Asking existing accounts to agree to a new version is separate work.
/// </summary>
internal static class TermsOfService
{
    /// <summary>The date the current wording was published to <c>/terms</c>.</summary>
    // TODO(terms): set to the final #803 wording's date when it's published (TODO.md, "Terms acceptance at sign-up").
    public const string CurrentVersion = "2026-12-02";

    public static bool IsCurrent(string? version) => string.Equals(version, CurrentVersion, StringComparison.Ordinal);
}
