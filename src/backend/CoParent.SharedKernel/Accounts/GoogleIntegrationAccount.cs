using System.Text;
using System.Text.Json;

namespace CoParent.SharedKernel.Accounts;

/// <summary>A Google account, by Google's stable account id (<c>sub</c>) and its email (shown to the parent).</summary>
public sealed record GoogleAccount(string Subject, string Email);

/// <summary>
/// One Google integration's connection for the signed-in parent (#642): Calendar and Photos each implement it. A parent
/// has at most one Google account shared by all their Google integrations, chosen independently of how they sign in.
/// Only ever the current parent's own connection, in the current family: never the co-parent's.
/// </summary>
public interface IGoogleServiceConnection
{
    /// <summary>The service's name, e.g. <c>calendar</c> or <c>photos</c>.</summary>
    string Service { get; }

    /// <summary>The Google account the parent connected this service with, or null when it isn't connected (or is older than #642).</summary>
    Task<GoogleAccount?> ConnectedAccountAsync(CancellationToken cancellationToken = default);
}

/// <summary>The Google account a parent signs in to Parenthesis with, if they linked one. Implemented by Identity.</summary>
public interface IGoogleSignInAccount
{
    Task<GoogleAccount?> ForUserAsync(Guid userId, CancellationToken cancellationToken = default);
}

/// <summary>
/// Which Google account a parent connects a Google service with (#642). If any of their Google services, this one
/// included (reconnecting after Google access stopped), still has a connection, that account is required: a service
/// can't silently use a different one, and changing it is an explicit "Change account" in Settings, which disconnects
/// them first. Otherwise their sign-in Google account, if any, is only suggested; they can pick another on Google's
/// page. Integration scopes are never granted by signing in.
/// </summary>
public sealed record GoogleAccountChoice(string? Hint, string? RequiredSubject, string? RequiredEmail)
{
    /// <summary>The OpenID scopes added to each service's own scope, so Parenthesis knows which account was chosen.</summary>
    public const string IdentityScopes = "openid email";

    public static async Task<GoogleAccountChoice> ForAsync(
        string service,
        IEnumerable<IGoogleServiceConnection> services,
        IGoogleSignInAccount signIn,
        Guid? userId,
        CancellationToken cancellationToken)
    {
        // The service being connected comes first: reconnecting it keeps its own account.
        foreach (var connected in services.OrderBy(s => s.Service == service ? 0 : 1))
        {
            if (await connected.ConnectedAccountAsync(cancellationToken) is { } shared)
            {
                return new GoogleAccountChoice(shared.Email, shared.Subject, shared.Email);
            }
        }

        var login = userId is { } id ? await signIn.ForUserAsync(id, cancellationToken) : null;
        return new GoogleAccountChoice(login?.Email, null, null);
    }

    /// <summary>
    /// Whether <paramref name="chosen"/> is an account this connection may use. Fails closed: a connection whose account
    /// Google didn't identify is never allowed, or a later service couldn't be held to it.
    /// </summary>
    public bool Allows(GoogleAccount? chosen) =>
        chosen is not null && (RequiredSubject is null || string.Equals(chosen.Subject, RequiredSubject, StringComparison.Ordinal));

    /// <summary>
    /// The account in the ID token Google's token endpoint returned with a service's tokens. That token came straight from
    /// Google over TLS in exchange for this server's code and client secret, so (OpenID Connect Core 3.1.3.7) its claims
    /// are read without a signature check; its audience must still be this client. Null when there's no usable token.
    /// </summary>
    public static GoogleAccount? ReadIdToken(string? idToken, string? clientId)
    {
        var parts = idToken?.Split('.');
        if (parts is not { Length: 3 } || string.IsNullOrEmpty(clientId))
        {
            return null;
        }

        try
        {
            var payload = parts[1].Replace('-', '+').Replace('_', '/');
            payload = payload.PadRight(payload.Length + ((4 - (payload.Length % 4)) % 4), '=');
            using var json = JsonDocument.Parse(Encoding.UTF8.GetString(Convert.FromBase64String(payload)));
            var root = json.RootElement;
            var audience = root.TryGetProperty("aud", out var aud) ? aud.GetString() : null;
            var subject = root.TryGetProperty("sub", out var sub) ? sub.GetString() : null;
            var email = root.TryGetProperty("email", out var mail) ? mail.GetString() : null;
            return audience == clientId && !string.IsNullOrEmpty(subject) && !string.IsNullOrEmpty(email)
                ? new GoogleAccount(subject, email)
                : null;
        }
        catch (Exception exception) when (exception is FormatException or JsonException or InvalidOperationException)
        {
            return null;
        }
    }
}
