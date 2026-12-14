using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CoParent.Infrastructure.Email;
using CoParent.Modules.Identity.Contracts;
using CoParent.Modules.Identity.Domain;
using CoParent.Modules.Identity.Infrastructure;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;

namespace CoParent.Modules.Identity.Endpoints;

/// <summary>What a sign-in with Google is for: signing in (or up), or linking Google to the signed-in account.</summary>
internal enum GoogleIntent
{
    SignIn,
    Link,
}

/// <summary>How a Google sign-in ended, for the page to act on.</summary>
internal enum GoogleOutcome
{
    /// <summary>Signed in to the account this Google account is linked to.</summary>
    SignedIn,

    /// <summary>A new parent account was made from a verified Google email, and is signed in: onboarding comes next.</summary>
    Created,

    /// <summary>
    /// The Google email belongs to an existing account, or a signed-in parent asked to link: the existing password or an
    /// emailed link must prove the account first. Nothing is linked yet.
    /// </summary>
    LinkRequired,

    /// <summary>The account is proven: the person must now confirm "Link Google". Nothing is linked yet.</summary>
    ConfirmLink,

    /// <summary>Google is now linked to the account.</summary>
    Linked,

    /// <summary>
    /// A new account would be made, but the person hasn't agreed to the current Terms of Service (#878): they must agree
    /// first. Nothing is made yet.
    /// </summary>
    TermsRequired,
}

/// <param name="Intent">Signing in (or up), or linking Google to the signed-in account.</param>
/// <param name="Language">The language chosen on the page, saved to a new account.</param>
/// <param name="TermsVersion">The Terms of Service version agreed to on the sign-up page (#878), if the box was ticked.</param>
internal sealed record GoogleStartRequest(GoogleIntent? Intent, string? Language = null, string? TermsVersion = null);

internal sealed record GoogleStartView(Uri Url);

internal sealed record GoogleCompleteRequest(string? Code, string? State);

internal sealed record GoogleLinkPasswordRequest(string? LinkToken, string? Password);

internal sealed record GoogleLinkTokenRequest(string? LinkToken);

internal sealed record GoogleAcceptTermsRequest(string? LinkToken, string? TermsVersion);

internal sealed record GoogleEmailLinkRequest(string? Token);

/// <param name="Outcome">How the sign-in ended.</param>
/// <param name="Email">The Google account's email, shown so the person knows which account they're linking.</param>
/// <param name="LinkToken">Carries the pending link to the next step; encrypted and short-lived.</param>
/// <param name="HasPassword">Whether the existing account has a password to prove it with (otherwise only the email link).</param>
/// <param name="TermsChanged">With <see cref="GoogleOutcome.TermsRequired"/>: the person agreed to an older version.</param>
internal sealed record GoogleSignInView(
    GoogleOutcome Outcome, string? Email = null, string? LinkToken = null, bool? HasPassword = null, bool? TermsChanged = null);

/// <param name="Available">False when sign-in with Google isn't set up on this server.</param>
/// <param name="Linked">Whether Google is linked as a way to sign in to this account.</param>
/// <param name="Email">The linked Google account's email.</param>
/// <param name="HasPassword">Whether the account also has a password.</param>
/// <param name="CanUnlink">Unlinking needs another way to sign in: a password.</param>
internal sealed record GoogleSignInStatus(bool Available, bool Linked, string? Email, bool HasPassword, bool CanUnlink);

internal sealed record AddPasswordRequest(string? Password);

/// <param name="Available">Whether the sign-in pages offer "Continue with Google" (false until a client is configured).</param>
internal sealed record GoogleAvailability(bool Available);

/// <summary>
/// Sign in with Google (#642), beside email and password. The session is still Parenthesis's own same-origin cookie with
/// antiforgery (ADR-0004); Google's tokens are never kept or used as a session. The flow is OAuth's code flow with
/// PKCE, a nonce and an encrypted ten-minute state bound to this browser by a <c>__Host-</c> cookie, so a callback link
/// can't be replayed in someone else's browser. A Google account whose email matches an existing account is never
/// linked automatically: the existing password, or a link emailed to that inbox, must prove the account, and then the
/// person confirms "Link Google". Only <c>openid email profile</c> is requested, so signing in grants no Calendar or
/// Photos access.
/// </summary>
internal static class GoogleSignInEndpoints
{
    public const string Provider = "Google";
    public const string BindingCookie = "__Host-parenthesis-google";
    public static readonly TimeSpan FlowLifetime = TimeSpan.FromMinutes(10);
    public static readonly TimeSpan EmailLinkLifetime = TimeSpan.FromHours(24);
    private const string StatePurpose = "CoParent.Identity.GoogleSignIn.State.v1";
    private const string LinkPurpose = "CoParent.Identity.GoogleSignIn.Link.v1";
    private const string EmailLinkPurpose = "CoParent.Identity.GoogleSignIn.EmailLink.v1";
    private const string SignUpPurpose = "CoParent.Identity.GoogleSignIn.SignUp.v1";
    private const string EmailTokenPurpose = "LinkGoogle";
    private const int MaxInputLength = 4096;

    public static void Map(RouteGroupBuilder anonymousAuth, IEndpointRouteBuilder api)
    {
        var google = anonymousAuth.MapGroup("/google");
        google.MapGet("/available", (IOptions<GoogleSignInOptions> options) => TypedResults.Ok(new GoogleAvailability(options.Value.IsOn)));
        google.MapPost("/start", Start);
        google.MapPost("/complete", CompleteAsync);
        google.MapPost("/accept-terms", AcceptTermsAsync);
        google.MapPost("/link/password", LinkWithPasswordAsync);
        google.MapPost("/link/email", LinkWithEmailAsync);
        google.MapPost("/link/confirm", ConfirmLinkAsync);
        google.MapPost("/link/email-details", EmailLinkDetailsAsync);
        google.MapPost("/link/email-confirm", ConfirmEmailLinkAsync);

        var signedIn = api.MapGroup("/auth").WithTags("Auth");
        signedIn.MapGet("/google", StatusAsync);
        signedIn.MapDelete("/google", UnlinkAsync);
        signedIn.MapPost("/password", AddPasswordAsync);
    }

    /// <summary>Starts a Google sign-in (or, signed in, linking Google): returns Google's consent page for this browser.</summary>
    private static async Task<Results<Ok<GoogleStartView>, ProblemHttpResult, UnauthorizedHttpResult>> Start(
        GoogleStartRequest? request,
        HttpContext http,
        UserManager<AppUser> users,
        IOptions<GoogleSignInOptions> options,
        GoogleSignInClient google,
        IDataProtectionProvider protection,
        PublicUrls urls)
    {
        if (!options.Value.IsOn)
        {
            return Unavailable();
        }

        var intent = request?.Intent ?? GoogleIntent.SignIn;
        Guid? userId = null;
        if (intent == GoogleIntent.Link)
        {
            // Linking is for the signed-in parent's own account; a child session has no user account.
            if (await users.GetUserAsync(http.User) is not { UserType: UserType.Adult } user)
            {
                return TypedResults.Unauthorized();
            }

            userId = user.Id;
        }

        var binding = Random();
        var verifier = Random();
        var nonce = Random();
        var challenge = WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.ASCII.GetBytes(verifier)));
        var language = UserLanguage.IsSupported(request?.Language) ? request!.Language : null;
        // Only a short version label; it's checked against the current version when Google sends the person back.
        var terms = intent == GoogleIntent.SignIn && Bounded(request?.TermsVersion) && request!.TermsVersion!.Length <= TermsAcceptance.VersionMaxLength
            ? request.TermsVersion
            : null;
        var state = Protect(protection, StatePurpose, new SignInState(intent, userId, verifier, nonce, Hash(binding), language, terms), FlowLifetime);
        http.Response.Cookies.Append(BindingCookie, binding, new CookieOptions
        {
            HttpOnly = true,
            Secure = true,
            // Lax, not Strict: Google's redirect back is a cross-site navigation. The value is only a random binding whose
            // hash is inside the encrypted state; it grants nothing on its own, and it's checked on the same-origin POST.
            SameSite = SameSiteMode.Lax,
            Path = "/",
            MaxAge = FlowLifetime,
            IsEssential = true,
        });
        return TypedResults.Ok(new GoogleStartView(google.AuthorizeUrl(RedirectUri(urls), state, challenge, nonce)));
    }

    /// <summary>Finishes the Google sign-in this browser started: signs in, creates an account, or asks to prove one.</summary>
    private static async Task<Results<Ok<GoogleSignInView>, ValidationProblem, ProblemHttpResult, UnauthorizedHttpResult>> CompleteAsync(
        GoogleCompleteRequest request,
        HttpContext http,
        UserManager<AppUser> users,
        SignInManager<AppUser> signIn,
        ISharedDeviceSessions devices,
        IOptions<GoogleSignInOptions> options,
        IOptions<SignUpOptions> signUp,
        GoogleSignInClient google,
        IDataProtectionProvider protection,
        PublicUrls urls,
        TermsAcceptances terms,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!options.Value.IsOn)
        {
            return Unavailable();
        }

        if (!Bounded(request.Code) || !Bounded(request.State)
            || Unprotect<SignInState>(protection, StatePurpose, request.State!) is not { } state
            || !BoundToThisBrowser(http, state.Binding))
        {
            return ExpiredLink();
        }

        GoogleIdentity identity;
        try
        {
            identity = await google.SignInAsync(request.Code!, state.Verifier, RedirectUri(urls), state.Nonce, cancellationToken);
        }
        catch (GoogleSignInException exception) when (exception.Rejected)
        {
            return ExpiredLink();
        }
        catch (GoogleSignInException)
        {
            return GoogleUnreachable();
        }

        // An address Google hasn't verified could belong to someone else: it never signs in, links
        // or makes an account, whatever else is true of it.
        if (!identity.EmailVerified)
        {
            return TypedResults.Problem(
                title: "Google hasn't verified this email address.",
                detail: "Verify the address with Google, or sign in with your email and password.",
                statusCode: StatusCodes.Status403Forbidden);
        }

        var linked = await users.FindByLoginAsync(Provider, identity.Subject);
        if (state.Intent == GoogleIntent.Link)
        {
            // Only the parent who started linking, still signed in, can continue it.
            if (state.UserId is not { } userId || await users.GetUserAsync(http.User) is not { } current || current.Id != userId)
            {
                return TypedResults.Unauthorized();
            }

            if (linked is not null)
            {
                return linked.Id == current.Id
                    ? TypedResults.Ok(new GoogleSignInView(GoogleOutcome.Linked, identity.Email))
                    : AlreadyUsed();
            }

            if (await GoogleLoginAsync(users, current) is not null)
            {
                return OneGoogleAccount();
            }

            return TypedResults.Ok(PendingLink(protection, state.Binding, current, identity, await users.HasPasswordAsync(current)));
        }

        if (linked is not null)
        {
            if (linked.UserType != UserType.Adult || await users.IsLockedOutAsync(linked))
            {
                return CantSignIn();
            }

            await SignInAsync(http, linked, signIn, devices, cancellationToken);
            return TypedResults.Ok(new GoogleSignInView(GoogleOutcome.SignedIn, identity.Email));
        }

        if (await users.FindByEmailAsync(identity.Email) is { } existing)
        {
            // Never linked automatically: the existing password or an emailed link must prove the account first.
            return TypedResults.Ok(PendingLink(protection, state.Binding, existing, identity, await users.HasPasswordAsync(existing)));
        }

        if (!signUp.Value.Allows(identity.Email))
        {
            return TypedResults.Problem(
                title: "Sign-up here is by invitation only.",
                detail: "This is a test site. Ask the Parenthesis team to add your email address.",
                statusCode: StatusCodes.Status403Forbidden);
        }

        var signUpRequest = new PendingGoogleSignUp(identity.Subject, identity.Email, DisplayName(identity), state.Binding, state.Language);
        if (!TermsOfService.IsCurrent(state.TermsVersion))
        {
            // Not agreed on the sign-up page (or "Continue with Google" on the sign-in page), or the terms changed since:
            // the person must agree to the current version before an account is made (#878).
            return TypedResults.Ok(new GoogleSignInView(
                GoogleOutcome.TermsRequired, identity.Email, Protect(protection, SignUpPurpose, signUpRequest, FlowLifetime),
                TermsChanged: state.TermsVersion is not null));
        }

        return (await CreateAccountAsync(http, signUpRequest, users, signIn, devices, terms, clock, cancellationToken)).Result switch
        {
            Ok<GoogleSignInView> ok => ok,
            ValidationProblem invalid => invalid,
            ProblemHttpResult problem => problem,
            var other => throw new InvalidOperationException($"Unexpected result {other.GetType().Name}."),
        };
    }

    /// <summary>
    /// "I agree" after <see cref="GoogleOutcome.TermsRequired"/> (#878): makes the account with its acceptance and signs
    /// in. Retrying after the account was made just signs in to it, with no second account or acceptance record.
    /// </summary>
    private static async Task<Results<Ok<GoogleSignInView>, ValidationProblem, ProblemHttpResult>> AcceptTermsAsync(
        GoogleAcceptTermsRequest request,
        HttpContext http,
        UserManager<AppUser> users,
        SignInManager<AppUser> signIn,
        ISharedDeviceSessions devices,
        IOptions<SignUpOptions> signUp,
        IDataProtectionProvider protection,
        TermsAcceptances terms,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!Bounded(request.LinkToken) || Unprotect<PendingGoogleSignUp>(protection, SignUpPurpose, request.LinkToken!) is not { } pending
            || !BoundToThisBrowser(http, pending.Binding))
        {
            return ExpiredLink();
        }

        if (string.IsNullOrWhiteSpace(request.TermsVersion))
        {
            return TermsAgreement.Missing();
        }

        if (!TermsOfService.IsCurrent(request.TermsVersion))
        {
            return TermsAgreement.Changed();
        }

        if (await users.FindByLoginAsync(Provider, pending.Subject) is { } linked)
        {
            // A retry after the account was made (or another tab made it): sign in to it, as Google sign-in would.
            return await SignInLinkedAsync(http, linked, pending.Email, signIn, users, devices, cancellationToken);
        }

        if (await users.FindByEmailAsync(pending.Email) is not null || !signUp.Value.Allows(pending.Email))
        {
            // Someone registered this email in the meantime, or sign-up closed: start again so the usual checks apply.
            return ExpiredLink();
        }

        return await CreateAccountAsync(http, pending, users, signIn, devices, terms, clock, cancellationToken);
    }

    /// <summary>
    /// Makes a parent account from a verified Google email, linked to that Google account, together with its acceptance of
    /// the current Terms of Service (#878): all three are saved in one transaction, or none is. Then signs in.
    /// </summary>
    private static async Task<Results<Ok<GoogleSignInView>, ValidationProblem, ProblemHttpResult>> CreateAccountAsync(
        HttpContext http,
        PendingGoogleSignUp pending,
        UserManager<AppUser> users,
        SignInManager<AppUser> signIn,
        ISharedDeviceSessions devices,
        TermsAcceptances terms,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var user = new AppUser
        {
            UserName = pending.Email,
            Email = pending.Email,
            // Google verified the address, so there's nothing to confirm.
            EmailConfirmed = true,
            DisplayName = pending.DisplayName,
            CreatedAt = clock.GetUtcNow(),
        };

        Results<Ok<GoogleSignInView>, ValidationProblem, ProblemHttpResult>? refused;
        try
        {
            refused = await terms.CreateAccountAsync<Results<Ok<GoogleSignInView>, ValidationProblem, ProblemHttpResult>?>(
                TermsOfService.CurrentVersion,
                async () =>
                {
                    var created = await users.CreateAsync(user);
                    if (!created.Succeeded)
                    {
                        return (null, TypedResults.ValidationProblem(AuthEndpoints.ToValidationErrors(created.Errors)));
                    }

                    // Another request may have linked this Google account first: then nothing here is kept.
                    var login = await users.AddLoginAsync(user, new UserLoginInfo(Provider, pending.Subject, pending.Email));
                    return login.Succeeded ? (user, null) : (null, AlreadyUsed());
                },
                cancellationToken);
        }
        catch (TermsAcceptanceFailedException)
        {
            return TermsAgreement.NotSaved();
        }
        catch (AccountAlreadyExistsException)
        {
            // A concurrent request (another tab, a double submit) made the account or linked this Google account first.
            // Nothing from this attempt was kept: sign in to the account that won, or refuse as the earlier checks would.
            if (await users.FindByLoginAsync(Provider, pending.Subject) is { } winner)
            {
                return await SignInLinkedAsync(http, winner, pending.Email, signIn, users, devices, cancellationToken);
            }

            return await users.FindByEmailAsync(pending.Email) is not null ? ExpiredLink() : AlreadyUsed();
        }

        if (refused is { } result)
        {
            return result;
        }

        if (pending.Language is { } language)
        {
            await UserLanguage.SetAsync(users, user, language);
        }

        await SignInAsync(http, user, signIn, devices, cancellationToken);
        return TypedResults.Ok(new GoogleSignInView(GoogleOutcome.Created, pending.Email));
    }

    /// <summary>Proves the existing account with its password. Nothing is linked yet: "Link Google" comes next.</summary>
    private static async Task<Results<Ok<GoogleSignInView>, ValidationProblem, ProblemHttpResult>> LinkWithPasswordAsync(
        GoogleLinkPasswordRequest request,
        HttpContext http,
        UserManager<AppUser> users,
        SignInManager<AppUser> signIn,
        IDataProtectionProvider protection)
    {
        if (!Bounded(request.LinkToken) || Unprotect<PendingGoogleLink>(protection, LinkPurpose, request.LinkToken!) is not { Proven: false } pending
            || !BoundToThisBrowser(http, pending.Binding) || await users.FindByIdAsync(pending.UserId.ToString()) is not { } user)
        {
            return ExpiredLink();
        }

        // Wrong passwords count toward the account's lockout, exactly as at sign-in.
        if (string.IsNullOrEmpty(request.Password)
            || !(await signIn.CheckPasswordSignInAsync(user, request.Password, lockoutOnFailure: true)).Succeeded)
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized, title: "That password isn't right.");
        }

        return TypedResults.Ok(new GoogleSignInView(
            GoogleOutcome.ConfirmLink, pending.Email, Protect(protection, LinkPurpose, pending with { Proven = true }, FlowLifetime)));
    }

    /// <summary>Emails the existing account a link to approve linking. Always 202: it never says more than the page did.</summary>
    private static async Task<Results<Accepted, ValidationProblem>> LinkWithEmailAsync(
        GoogleLinkTokenRequest request,
        HttpContext http,
        UserManager<AppUser> users,
        AccountEmails emails,
        IDataProtectionProvider protection,
        CancellationToken cancellationToken)
    {
        if (!Bounded(request.LinkToken) || Unprotect<PendingGoogleLink>(protection, LinkPurpose, request.LinkToken!) is not { } pending
            || !BoundToThisBrowser(http, pending.Binding))
        {
            return ExpiredLink();
        }

        if (await users.FindByIdAsync(pending.UserId.ToString()) is { UserType: UserType.Adult } user)
        {
            // An Identity token bound to the account's security stamp: linking (or a password change) spends it.
            var token = await users.GenerateUserTokenAsync(user, TokenOptions.DefaultProvider, EmailTokenPurpose + ":" + pending.Subject);
            var link = Protect(protection, EmailLinkPurpose, new EmailGoogleLink(user.Id, pending.Subject, pending.Email, token), EmailLinkLifetime);
            await emails.SendLinkGoogleAsync(user, pending.Email, link, cancellationToken);
        }

        return TypedResults.Accepted((string?)null);
    }

    /// <summary>"Link Google", after the password proved the account: links it and signs in, in this browser only.</summary>
    private static async Task<Results<Ok<GoogleSignInView>, ValidationProblem, ProblemHttpResult>> ConfirmLinkAsync(
        GoogleLinkTokenRequest request,
        HttpContext http,
        UserManager<AppUser> users,
        SignInManager<AppUser> signIn,
        ISharedDeviceSessions devices,
        IDataProtectionProvider protection,
        CancellationToken cancellationToken)
    {
        if (!Bounded(request.LinkToken) || Unprotect<PendingGoogleLink>(protection, LinkPurpose, request.LinkToken!) is not { Proven: true } pending
            || !BoundToThisBrowser(http, pending.Binding) || await users.FindByIdAsync(pending.UserId.ToString()) is not { } user)
        {
            return ExpiredLink();
        }

        if (await LinkAsync(users, user, pending.Subject, pending.Email) is { } refused)
        {
            return refused;
        }

        http.Response.Cookies.Delete(BindingCookie, new CookieOptions { HttpOnly = true, Secure = true, Path = "/", SameSite = SameSiteMode.Lax });
        await SignInAsync(http, user, signIn, devices, cancellationToken);
        return TypedResults.Ok(new GoogleSignInView(GoogleOutcome.Linked, pending.Email));
    }

    /// <summary>What an emailed link would link, for its page to show before "Link Google". Changes nothing.</summary>
    private static async Task<Results<Ok<GoogleSignInView>, ValidationProblem>> EmailLinkDetailsAsync(
        GoogleEmailLinkRequest request, UserManager<AppUser> users, IDataProtectionProvider protection) =>
        await ReadEmailLinkAsync(request, users, protection) is { } link
            ? TypedResults.Ok(new GoogleSignInView(GoogleOutcome.ConfirmLink, link.Link.Email))
            : InvalidEmailLink();

    /// <summary>
    /// "Link Google" from the emailed link: links the Google account. It doesn't sign in; the parent signs in with Google
    /// (or their password) next. Linking changes the security stamp, which spends the link and signs out other sessions.
    /// </summary>
    private static async Task<Results<Ok<GoogleSignInView>, ValidationProblem, ProblemHttpResult>> ConfirmEmailLinkAsync(
        GoogleEmailLinkRequest request, UserManager<AppUser> users, IDataProtectionProvider protection)
    {
        if (await ReadEmailLinkAsync(request, users, protection) is not { } found)
        {
            return InvalidEmailLink();
        }

        if (await LinkAsync(users, found.User, found.Link.Subject, found.Link.Email) is { } refused)
        {
            return refused;
        }

        return TypedResults.Ok(new GoogleSignInView(GoogleOutcome.Linked, found.Link.Email));
    }

    /// <summary>The signed-in parent's Google sign-in: whether it's linked, and whether it can be unlinked.</summary>
    private static async Task<Results<Ok<GoogleSignInStatus>, UnauthorizedHttpResult>> StatusAsync(
        ClaimsPrincipal principal, UserManager<AppUser> users, IOptions<GoogleSignInOptions> options)
    {
        if (await users.GetUserAsync(principal) is not { UserType: UserType.Adult } user)
        {
            return TypedResults.Unauthorized();
        }

        var login = await GoogleLoginAsync(users, user);
        var hasPassword = await users.HasPasswordAsync(user);
        return TypedResults.Ok(new GoogleSignInStatus(options.Value.IsOn, login is not null, login?.ProviderDisplayName, hasPassword, login is not null && hasPassword));
    }

    /// <summary>Unlinks Google as a way to sign in. Needs a password, so the parent is never locked out of their account.</summary>
    private static async Task<Results<NoContent, UnauthorizedHttpResult, ProblemHttpResult>> UnlinkAsync(
        ClaimsPrincipal principal, UserManager<AppUser> users, SignInManager<AppUser> signIn)
    {
        if (await users.GetUserAsync(principal) is not { UserType: UserType.Adult } user)
        {
            return TypedResults.Unauthorized();
        }

        if (await GoogleLoginAsync(users, user) is not { } login)
        {
            return TypedResults.NoContent();
        }

        if (!await users.HasPasswordAsync(user))
        {
            return TypedResults.Problem(
                title: "Add a password first.",
                detail: "Google is your only way to sign in. Add a password, then you can unlink Google.",
                statusCode: StatusCodes.Status409Conflict);
        }

        // Also changes the security stamp; this session is refreshed so the parent stays signed in here.
        await users.RemoveLoginAsync(user, login.LoginProvider, login.ProviderKey);
        await signIn.RefreshSignInAsync(user);
        return TypedResults.NoContent();
    }

    /// <summary>Adds a password to an account that has none (made with Google), so it has a second way to sign in.</summary>
    private static async Task<Results<NoContent, UnauthorizedHttpResult, ValidationProblem, ProblemHttpResult>> AddPasswordAsync(
        AddPasswordRequest request, ClaimsPrincipal principal, UserManager<AppUser> users, SignInManager<AppUser> signIn)
    {
        if (await users.GetUserAsync(principal) is not { UserType: UserType.Adult } user)
        {
            return TypedResults.Unauthorized();
        }

        if (await users.HasPasswordAsync(user))
        {
            return TypedResults.Problem(
                title: "This account already has a password.",
                detail: "To change it, use \"Forgot your password?\" on the sign-in page.",
                statusCode: StatusCodes.Status409Conflict);
        }

        if (string.IsNullOrEmpty(request.Password))
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["password"] = ["Enter a password."] });
        }

        var result = await users.AddPasswordAsync(user, request.Password);
        if (!result.Succeeded)
        {
            return TypedResults.ValidationProblem(AuthEndpoints.ToValidationErrors(result.Errors));
        }

        await signIn.RefreshSignInAsync(user);
        return TypedResults.NoContent();
    }

    /// <summary>Links the Google account, unless it's already another account's, or this account already has one.</summary>
    private static async Task<ProblemHttpResult?> LinkAsync(UserManager<AppUser> users, AppUser user, string subject, string email)
    {
        if (user.UserType != UserType.Adult)
        {
            return CantSignIn();
        }

        if (await users.FindByLoginAsync(Provider, subject) is { } owner)
        {
            return owner.Id == user.Id ? null : AlreadyUsed();
        }

        if (await GoogleLoginAsync(users, user) is not null)
        {
            return OneGoogleAccount();
        }

        var added = await users.AddLoginAsync(user, new UserLoginInfo(Provider, subject, email));
        if (!added.Succeeded)
        {
            return AlreadyUsed();
        }

        // A new way into the account: other sessions end, and an emailed link that did this can't be used again.
        await users.UpdateSecurityStampAsync(user);
        return null;
    }

    private static async Task<(AppUser User, EmailGoogleLink Link)?> ReadEmailLinkAsync(
        GoogleEmailLinkRequest request, UserManager<AppUser> users, IDataProtectionProvider protection)
    {
        if (!Bounded(request.Token) || Unprotect<EmailGoogleLink>(protection, EmailLinkPurpose, request.Token!) is not { } link
            || await users.FindByIdAsync(link.UserId.ToString()) is not { } user
            || !await users.VerifyUserTokenAsync(user, TokenOptions.DefaultProvider, EmailTokenPurpose + ":" + link.Subject, link.Token))
        {
            return null;
        }

        return (user, link);
    }

    private static async Task<UserLoginInfo?> GoogleLoginAsync(UserManager<AppUser> users, AppUser user) =>
        (await users.GetLoginsAsync(user)).FirstOrDefault(l => l.LoginProvider == Provider);

    /// <summary>Signs in exactly as a password sign-in does, including the binding to this parent's shared device (#153).</summary>
    /// <summary>Signs in to the parent account already linked to this Google account, unless it can't sign in.</summary>
    private static async Task<Results<Ok<GoogleSignInView>, ValidationProblem, ProblemHttpResult>> SignInLinkedAsync(
        HttpContext http,
        AppUser linked,
        string email,
        SignInManager<AppUser> signIn,
        UserManager<AppUser> users,
        ISharedDeviceSessions devices,
        CancellationToken cancellationToken)
    {
        if (linked.UserType != UserType.Adult || await users.IsLockedOutAsync(linked))
        {
            return CantSignIn();
        }

        await SignInAsync(http, linked, signIn, devices, cancellationToken);
        return TypedResults.Ok(new GoogleSignInView(GoogleOutcome.SignedIn, email));
    }

    private static async Task SignInAsync(
        HttpContext http, AppUser user, SignInManager<AppUser> signIn, ISharedDeviceSessions devices, CancellationToken cancellationToken)
    {
        var device = await devices.FindForParentAsync(http, user.Id, cancellationToken);
        await signIn.SignInWithClaimsAsync(
            user, isPersistent: true, device is { } id ? [new Claim(SharedDeviceClaims.DeviceId, id.ToString())] : []);
    }

    private static GoogleSignInView PendingLink(IDataProtectionProvider protection, string binding, AppUser user, GoogleIdentity identity, bool hasPassword) =>
        new(GoogleOutcome.LinkRequired, identity.Email,
            Protect(protection, LinkPurpose, new PendingGoogleLink(user.Id, identity.Subject, identity.Email, binding, Proven: false), FlowLifetime),
            hasPassword);

    private static string DisplayName(GoogleIdentity identity)
    {
        var name = identity.Name ?? identity.Email.Split('@')[0];
        return name.Length > AppUser.DisplayNameMaxLength ? name[..AppUser.DisplayNameMaxLength] : name;
    }

    /// <summary>True when this browser holds the cookie set when it started the sign-in.</summary>
    private static bool BoundToThisBrowser(HttpContext http, string bindingHash) =>
        http.Request.Cookies.TryGetValue(BindingCookie, out var binding) && !string.IsNullOrEmpty(binding)
        && CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(Hash(binding)), Encoding.ASCII.GetBytes(bindingHash));

    private static bool Bounded(string? value) => !string.IsNullOrWhiteSpace(value) && value.Length <= MaxInputLength;

    private static string Random() => WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));

    private static string Hash(string value) => WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

    private static Uri RedirectUri(PublicUrls urls) => urls.Build(GoogleSignInOptions.CallbackPath, new Dictionary<string, string?>());

    private static string Protect<T>(IDataProtectionProvider protection, string purpose, T value, TimeSpan lifetime) =>
        protection.CreateProtector(purpose).ToTimeLimitedDataProtector().Protect(JsonSerializer.Serialize(value), lifetime);

    private static T? Unprotect<T>(IDataProtectionProvider protection, string purpose, string value)
        where T : class
    {
        try
        {
            return JsonSerializer.Deserialize<T>(protection.CreateProtector(purpose).ToTimeLimitedDataProtector().Unprotect(value));
        }
        catch (Exception exception) when (exception is CryptographicException or JsonException or FormatException)
        {
            return null;
        }
    }

    private static ProblemHttpResult Unavailable() => TypedResults.Problem(
        title: "Sign in with Google isn't available.",
        detail: "Sign in with your email and password.",
        statusCode: StatusCodes.Status409Conflict);

    private static ValidationProblem ExpiredLink() => TypedResults.ValidationProblem(new Dictionary<string, string[]>
    {
        ["state"] = ["This Google sign-in has expired or was started in another browser. Start again."],
    });

    private static ValidationProblem InvalidEmailLink() => TypedResults.ValidationProblem(new Dictionary<string, string[]>
    {
        ["token"] = ["This link is invalid, has expired or was already used."],
    });

    private static ProblemHttpResult GoogleUnreachable() => TypedResults.Problem(
        title: "Google didn't answer.",
        detail: "Parenthesis couldn't finish signing in with Google. Try again in a few minutes.",
        statusCode: StatusCodes.Status502BadGateway);

    private static ProblemHttpResult AlreadyUsed() => TypedResults.Problem(
        title: "This Google account is already linked to another Parenthesis account.",
        detail: "Sign in with that account, or choose a different Google account.",
        statusCode: StatusCodes.Status409Conflict);

    private static ProblemHttpResult OneGoogleAccount() => TypedResults.Problem(
        title: "Another Google account is already linked.",
        detail: "Unlink it in Settings first; an account can sign in with one Google account.",
        statusCode: StatusCodes.Status409Conflict);

    private static ProblemHttpResult CantSignIn() => TypedResults.Problem(
        title: "You can't sign in to this account right now.",
        detail: "Try again later, or sign in with your email and password.",
        statusCode: StatusCodes.Status403Forbidden);

    private sealed record SignInState(
        GoogleIntent Intent, Guid? UserId, string Verifier, string Nonce, string Binding, string? Language, string? TermsVersion = null);

    /// <summary>A verified Google identity waiting for the person to agree to the Terms of Service before an account is made.</summary>
    private sealed record PendingGoogleSignUp(string Subject, string Email, string DisplayName, string Binding, string? Language);

    private sealed record PendingGoogleLink(Guid UserId, string Subject, string Email, string Binding, bool Proven);

    private sealed record EmailGoogleLink(Guid UserId, string Subject, string Email, string Token);
}
