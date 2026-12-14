namespace CoParent.Modules.Identity.Domain;

/// <summary>
/// A parent's agreement to one version of the Terms of Service (#878): which account, which exact version, and when the
/// server recorded it. One record per account and version, so a retried sign-up can't add a second one.
/// </summary>
internal sealed class TermsAcceptance
{
    public const int VersionMaxLength = 32;

    public Guid Id { get; init; } = Guid.CreateVersion7();

    public Guid UserId { get; init; }

    public required string TermsVersion { get; init; }

    /// <summary>Set from the server's clock, never from the request.</summary>
    public DateTimeOffset AcceptedAt { get; init; }
}
