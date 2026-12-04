using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace CoParent.Modules.Identity.Infrastructure;

/// <summary>
/// Sign in with Google (#642), configured under <c>GoogleSignIn</c>. Without a client id and secret it's off: the sign-in
/// pages offer only email and password, and nothing calls Google. It can be the same OAuth web client as Google
/// Calendar's, with this page's callback added to its redirect URIs.
/// </summary>
internal sealed class GoogleSignInOptions
{
    public const string Section = "GoogleSignIn";

    /// <summary>
    /// The only scopes requested: who the person is and their email. Signing in never grants Calendar, Photos or any
    /// other Google access; those are asked for separately when a parent connects them in Settings.
    /// </summary>
    public const string Scopes = "openid email profile";

    /// <summary>Where Google sends the person back to, under <c>App:PublicBaseUrl</c>. Registered in Google Cloud.</summary>
    public const string CallbackPath = "/sign-in/google";

    /// <summary>The OAuth web client id from Google Cloud: the only audience an ID token may have.</summary>
    public string? ClientId { get; set; }

    /// <summary>The OAuth client secret. Key Vault in Azure, user-secrets locally; never in the repository.</summary>
    public string? ClientSecret { get; set; }

    /// <summary>Lets an environment switch sign-in with Google off while keeping its client.</summary>
    public bool Enabled { get; set; } = true;

    public bool IsOn => Enabled && !string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(ClientSecret);
}

/// <summary>Who Google says signed in, from an ID token this server validated. Never a session token.</summary>
/// <param name="Subject">Google's stable account id (<c>sub</c>): what a linked sign-in is keyed on, never the email.</param>
/// <param name="Email">The Google account's email address.</param>
/// <param name="EmailVerified">Whether Google has verified that the account owns the address.</param>
/// <param name="Name">The account's display name, when Google shares it.</param>
internal sealed record GoogleIdentity(string Subject, string Email, bool EmailVerified, string? Name);

/// <summary>A Google sign-in that can't be completed, in terms the endpoints answer with. Never holds token text.</summary>
internal sealed class GoogleSignInException : Exception
{
    public GoogleSignInException()
    {
    }

    public GoogleSignInException(string message)
        : base(message)
    {
    }

    public GoogleSignInException(string message, Exception innerException)
        : base(message, innerException)
    {
    }

    /// <summary>True when the code was expired, used or not ours; false when Google couldn't be reached.</summary>
    public bool Rejected { get; init; }
}

/// <summary>
/// Google's OAuth endpoints for sign-in, through the <see cref="ClientName"/> HttpClient, which has no request logging:
/// bodies hold codes and tokens. The ID token comes straight from Google's token endpoint over TLS, and is still checked
/// in full: Google's signature, issuer, audience (this client), expiry and the nonce this server issued.
/// </summary>
internal sealed class GoogleSignInClient(IHttpClientFactory clients, IOptions<GoogleSignInOptions> options, GoogleSigningKeys keys, TimeProvider clock)
{
    public const string ClientName = "google-sign-in";

    public static readonly Uri AuthorizeEndpoint = new("https://accounts.google.com/o/oauth2/v2/auth");
    public static readonly Uri TokenEndpoint = new("https://oauth2.googleapis.com/token");

    /// <summary>Google's two spellings of its issuer (OpenID Connect discovery document).</summary>
    public static readonly IReadOnlyList<string> Issuers = ["https://accounts.google.com", "accounts.google.com"];

    /// <summary>
    /// The consent page: only <see cref="GoogleSignInOptions.Scopes"/>, no offline access and no previously granted
    /// scopes, so signing in can never carry Calendar or Photos access with it. <paramref name="selectAccount"/> lets the
    /// person choose which Google account to use.
    /// </summary>
    public Uri AuthorizeUrl(Uri redirectUri, string state, string codeChallenge, string nonce, bool selectAccount = true) =>
        new(QueryHelpers.AddQueryString(AuthorizeEndpoint.ToString(), new Dictionary<string, string?>
        {
            ["client_id"] = options.Value.ClientId,
            ["redirect_uri"] = redirectUri.ToString(),
            ["response_type"] = "code",
            ["scope"] = GoogleSignInOptions.Scopes,
            ["include_granted_scopes"] = "false",
            ["state"] = state,
            ["nonce"] = nonce,
            ["code_challenge"] = codeChallenge,
            ["code_challenge_method"] = "S256",
            ["prompt"] = selectAccount ? "select_account" : null,
        }));

    /// <summary>Exchanges the code for Google's ID token and returns the identity in it, after validating it.</summary>
    public async Task<GoogleIdentity> SignInAsync(string code, string codeVerifier, Uri redirectUri, string nonce, CancellationToken cancellationToken)
    {
        string idToken;
        try
        {
            using var response = await clients.CreateClient(ClientName).PostAsync(TokenEndpoint, new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["grant_type"] = "authorization_code",
                ["code"] = code,
                ["code_verifier"] = codeVerifier,
                ["redirect_uri"] = redirectUri.ToString(),
                ["client_id"] = options.Value.ClientId!,
                ["client_secret"] = options.Value.ClientSecret!,
            }), cancellationToken);
            if ((int)response.StatusCode is >= 400 and < 500)
            {
                throw new GoogleSignInException("Google refused the sign-in code.") { Rejected = true };
            }

            response.EnsureSuccessStatusCode();
            var body = await response.Content.ReadFromJsonAsync<TokenResponse>(cancellationToken);
            idToken = body?.IdToken ?? throw new GoogleSignInException("Google sent no ID token.") { Rejected = true };
        }
        catch (Exception exception) when (exception is HttpRequestException or TaskCanceledException or JsonException)
        {
            throw new GoogleSignInException("Google couldn't be reached.", exception);
        }

        return await ValidateAsync(idToken, nonce, cancellationToken);
    }

    /// <summary>Validates Google's ID token: signature by Google's current keys, issuer, audience, expiry and nonce.</summary>
    public async Task<GoogleIdentity> ValidateAsync(string idToken, string nonce, CancellationToken cancellationToken)
    {
        var parameters = new TokenValidationParameters
        {
            ValidIssuers = Issuers,
            ValidAudience = options.Value.ClientId,
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            RequireExpirationTime = true,
            RequireSignedTokens = true,
            ValidAlgorithms = [SecurityAlgorithms.RsaSha256],
            ClockSkew = TimeSpan.FromMinutes(2),
            LifetimeValidator = (notBefore, expires, _, validation) =>
            {
                var now = clock.GetUtcNow().UtcDateTime;
                return expires is { } end && end.Add(validation.ClockSkew) > now
                    && (notBefore is not { } start || start.Subtract(validation.ClockSkew) <= now);
            },
            IssuerSigningKeyResolver = (_, _, kid, _) => keys.Current(kid),
        };

        await keys.EnsureAsync(KeyId(idToken), cancellationToken);
        var result = await new JsonWebTokenHandler().ValidateTokenAsync(idToken, parameters);
        if (!result.IsValid || result.SecurityToken is not JsonWebToken token)
        {
            throw new GoogleSignInException("Google's ID token isn't valid.") { Rejected = true };
        }

        // The nonce ties this token to the sign-in this server started in this browser; a replayed token fails here.
        var tokenNonce = token.TryGetPayloadValue<string>("nonce", out var value) ? value : null;
        if (tokenNonce is null || !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(tokenNonce), Encoding.UTF8.GetBytes(nonce)))
        {
            throw new GoogleSignInException("Google's ID token is for another sign-in.") { Rejected = true };
        }

        var email = token.TryGetPayloadValue<string>("email", out var mail) ? mail.Trim() : null;
        if (string.IsNullOrEmpty(token.Subject) || string.IsNullOrEmpty(email))
        {
            throw new GoogleSignInException("Google's ID token has no account or email.") { Rejected = true };
        }

        var verified = token.TryGetPayloadValue<bool>("email_verified", out var flag) && flag;
        var name = token.TryGetPayloadValue<string>("name", out var full) && !string.IsNullOrWhiteSpace(full) ? full.Trim() : null;
        return new GoogleIdentity(token.Subject, email, verified, name);
    }

    private static string? KeyId(string idToken)
    {
        try
        {
            return new JsonWebToken(idToken).Kid;
        }
        catch (ArgumentException)
        {
            return null;
        }
    }

    private sealed record TokenResponse([property: JsonPropertyName("id_token")] string? IdToken);
}

/// <summary>
/// Google's public signing keys (its JWKS), cached for an hour and fetched again when a token names a key that isn't
/// known yet (Google rotates its keys). Shared by every request.
/// </summary>
internal sealed class GoogleSigningKeys(IHttpClientFactory clients, TimeProvider clock) : IDisposable
{
    public static readonly Uri KeysEndpoint = new("https://www.googleapis.com/oauth2/v3/certs");
    private static readonly TimeSpan _lifetime = TimeSpan.FromHours(1);
    private readonly SemaphoreSlim _gate = new(1, 1);
    private IReadOnlyList<SecurityKey> _keys = [];
    private DateTimeOffset _fetchedAt = DateTimeOffset.MinValue;

    public IEnumerable<SecurityKey> Current(string? kid) =>
        kid is null ? _keys : _keys.Where(k => string.Equals(k.KeyId, kid, StringComparison.Ordinal));

    public async Task EnsureAsync(string? kid, CancellationToken cancellationToken)
    {
        if (Fresh() && Current(kid).Any())
        {
            return;
        }

        await _gate.WaitAsync(cancellationToken);
        try
        {
            if (Fresh() && Current(kid).Any())
            {
                return;
            }

            var json = await clients.CreateClient(GoogleSignInClient.ClientName).GetStringAsync(KeysEndpoint, cancellationToken);
            _keys = [.. new JsonWebKeySet(json).GetSigningKeys()];
            _fetchedAt = clock.GetUtcNow();
        }
        catch (Exception exception) when (exception is HttpRequestException or TaskCanceledException or ArgumentException)
        {
            throw new GoogleSignInException("Google's signing keys couldn't be fetched.", exception);
        }
        finally
        {
            _gate.Release();
        }
    }

    private bool Fresh() => clock.GetUtcNow() - _fetchedAt < _lifetime;

    public void Dispose() => _gate.Dispose();
}
