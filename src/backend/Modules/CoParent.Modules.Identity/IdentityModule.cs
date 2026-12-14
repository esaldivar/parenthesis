using System.Security.Claims;
using System.Threading.RateLimiting;
using CoParent.Infrastructure.Persistence;
using CoParent.Modules.Identity.Contracts;
using CoParent.Modules.Identity.Domain;
using CoParent.Modules.Identity.Endpoints;
using CoParent.Modules.Identity.Infrastructure;
using CoParent.Modules.Identity.Infrastructure.Persistence;
using CoParent.SharedKernel.Accounts;
using CoParent.SharedKernel.Security;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace CoParent.Modules.Identity;

public static class IdentityModule
{
    public const string SessionCookieName = "__Host-parenthesis";

    public static IServiceCollection AddIdentityModule(this IServiceCollection services)
    {
        services.AddModuleDbContext<IdentityModuleDbContext>();

        services.AddIdentityCore<AppUser>(options =>
            {
                // NIST SP 800-63B: length over composition rules.
                options.Password.RequiredLength = 12;
                options.Password.RequireDigit = false;
                options.Password.RequireLowercase = false;
                options.Password.RequireUppercase = false;
                options.Password.RequireNonAlphanumeric = false;
                options.Password.RequiredUniqueChars = 1;

                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
                options.Lockout.AllowedForNewUsers = true;

                options.User.RequireUniqueEmail = true;
                options.SignIn.RequireConfirmedEmail = true;
            })
            .AddEntityFrameworkStores<IdentityModuleDbContext>()
            .AddSignInManager()
            .AddDefaultTokenProviders();
        services.AddScoped<AccountEmails>();
        services.AddScoped<TermsAcceptances>();
        services.AddScoped<IUserDirectory, UserDirectory>();
        services.AddScoped<IAccountRemoval, AccountRemoval>();
        services.AddScoped<IParentSessions, ParentSessions>();

        // Sign in with Google (#642): off until a client id and secret are set. Its HttpClient logs nothing (tokens).
        services.AddOptions<GoogleSignInOptions>().BindConfiguration(GoogleSignInOptions.Section);
        services.AddHttpClient(GoogleSignInClient.ClientName, client => client.Timeout = TimeSpan.FromSeconds(15)).RemoveAllLoggers();
        services.AddSingleton<GoogleSigningKeys>();
        services.AddScoped<GoogleSignInClient>();
        services.AddScoped<IGoogleSignInAccount, GoogleSignInAccount>();

        // Identity rebuilds the principal when it re-checks the security stamp; keep the shared-device binding (#153).
        services.Configure<SecurityStampValidatorOptions>(options => options.OnRefreshingPrincipal = context =>
        {
            if (context.CurrentPrincipal?.FindFirst(SharedDeviceClaims.DeviceId) is { } device
                && context.NewPrincipal?.Identity is ClaimsIdentity identity)
            {
                identity.AddClaim(new Claim(SharedDeviceClaims.DeviceId, device.Value));
            }

            return Task.CompletedTask;
        });

        services.AddAuthentication(IdentityConstants.ApplicationScheme).AddIdentityCookies();
        services.ConfigureApplicationCookie(options =>
        {
            // __Host- prefix: Secure, Path=/, no Domain, so the cookie can't be set or scoped by a sibling subdomain.
            options.Cookie.Name = SessionCookieName;
            options.Cookie.HttpOnly = true;
            options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
            options.Cookie.SameSite = SameSiteMode.Strict;
            options.ExpireTimeSpan = TimeSpan.FromDays(14);
            options.SlidingExpiration = true;

            // An API answers with status codes, not redirects to a login page.
            options.Events.OnRedirectToLogin = context => SetStatus(context.Response, StatusCodes.Status401Unauthorized);
            options.Events.OnRedirectToAccessDenied = context => SetStatus(context.Response, StatusCodes.Status403Forbidden);

            // Child sessions (ADR-0006) have no user account, so the security-stamp check doesn't apply. They're
            // re-checked on every request instead: an archived child, disabled access or a removed device ends them
            // at once. Parent sessions keep Identity's own validation; one started on a shared device is also checked
            // against that device on every request, so revocation, expiry or lost family access end it at once (#153).
            var validateParent = options.Events.OnValidatePrincipal;
            options.Events.OnValidatePrincipal = async context =>
            {
                if (context.Principal?.GetChildSession() is not { } child)
                {
                    if (context.Principal?.FindFirst(SharedDeviceClaims.DeviceId)?.Value is { } boundDevice
                        && !await IsSharedDeviceSessionValidAsync(context.HttpContext, context.Principal, boundDevice))
                    {
                        context.RejectPrincipal();
                        await context.HttpContext.SignOutAsync(IdentityConstants.ApplicationScheme);
                        return;
                    }

                    await validateParent(context);
                    return;
                }

                var validator = context.HttpContext.RequestServices.GetRequiredService<IChildSessionValidator>();
                if (!await validator.IsValidAsync(child, context.HttpContext.RequestAborted))
                {
                    context.RejectPrincipal();
                    await context.HttpContext.SignOutAsync(IdentityConstants.ApplicationScheme);
                }
            };
        });
        services.AddAuthorization();

        services.AddOptions<AuthRateLimitOptions>().BindConfiguration(AuthRateLimitOptions.Section);
        services.AddOptions<SignUpOptions>().BindConfiguration(SignUpOptions.Section);
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy(AuthEndpoints.RateLimitPolicy, context =>
            {
                var limit = context.RequestServices.GetRequiredService<IOptions<AuthRateLimitOptions>>().Value;
                return RateLimitPartition.GetFixedWindowLimiter(
                    context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                    _ => new FixedWindowRateLimiterOptions { PermitLimit = limit.PermitLimit, Window = limit.Window });
            });
        });

        return services;
    }

    /// <summary>Maps /auth/* and /me onto the host's /api group (which supplies authorization and antiforgery).</summary>
    public static IEndpointRouteBuilder MapIdentityEndpoints(this IEndpointRouteBuilder api)
    {
        AuthEndpoints.Map(api);
        return api;
    }

    private static async Task<bool> IsSharedDeviceSessionValidAsync(HttpContext http, ClaimsPrincipal principal, string boundDevice)
    {
        if (!Guid.TryParse(boundDevice, out var deviceId) || principal.GetUserId() is not { } userId)
        {
            return false;
        }

        var devices = http.RequestServices.GetRequiredService<ISharedDeviceSessions>();
        return await devices.IsParentSessionValidAsync(deviceId, userId, http.RequestAborted);
    }

    private static Task SetStatus(HttpResponse response, int statusCode)
    {
        response.StatusCode = statusCode;
        return Task.CompletedTask;
    }
}

/// <summary>Per-client limit on register/login attempts. Configurable so tests and environments can tune it.</summary>
internal sealed class AuthRateLimitOptions
{
    public const string Section = "Identity:AuthRateLimit";

    public int PermitLimit { get; set; } = 10;

    public TimeSpan Window { get; set; } = TimeSpan.FromMinutes(1);
}

/// <summary>
/// Who may create an account. Open by default (production). The development site sets <see cref="InviteOnly"/> and lists
/// its testers, so only they can register there (owner decision, October 18, 2026).
/// </summary>
internal sealed class SignUpOptions
{
    public const string Section = "Identity:SignUp";

    private static readonly char[] _separators = [',', ';', ' ', '\t', '\r', '\n'];

    /// <summary>When true, only <see cref="AllowedEmails"/> can register. True with an empty list means nobody can.</summary>
    public bool InviteOnly { get; set; }

    /// <summary>Tester email addresses, separated by commas, semicolons or spaces (one setting, easy to keep in Azure).</summary>
    public string AllowedEmails { get; set; } = "";

    public bool Allows(string email) =>
        !InviteOnly
        || AllowedEmails.Split(_separators, StringSplitOptions.RemoveEmptyEntries)
            .Any(allowed => string.Equals(allowed, email, StringComparison.OrdinalIgnoreCase));
}
