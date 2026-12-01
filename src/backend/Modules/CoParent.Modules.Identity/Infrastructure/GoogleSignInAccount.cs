using CoParent.Modules.Identity.Domain;
using CoParent.Modules.Identity.Endpoints;
using CoParent.SharedKernel.Accounts;
using Microsoft.AspNetCore.Identity;

namespace CoParent.Modules.Identity.Infrastructure;

/// <summary>
/// The Google account a parent signs in with, if any (#642). Google integrations only suggest it when the parent first
/// connects one; it never grants them anything, and connecting another account never changes how the parent signs in.
/// </summary>
internal sealed class GoogleSignInAccount(UserManager<AppUser> users) : IGoogleSignInAccount
{
    public async Task<GoogleAccount?> ForUserAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        if (await users.FindByIdAsync(userId.ToString()) is not { } user)
        {
            return null;
        }

        var login = (await users.GetLoginsAsync(user)).FirstOrDefault(l => l.LoginProvider == GoogleSignInEndpoints.Provider);
        return login?.ProviderDisplayName is { Length: > 0 } email ? new GoogleAccount(login.ProviderKey, email) : null;
    }
}
