using CoParent.Modules.Memories.Infrastructure.Persistence;
using CoParent.SharedKernel.Accounts;
using CoParent.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace CoParent.Modules.Memories.Infrastructure;

/// <summary>The signed-in parent's Google Photos connection, as one of their shared-account Google services (#642).</summary>
internal sealed class GooglePhotosServiceConnection(MemoriesDbContext db, ITenantContext tenant) : IGoogleServiceConnection
{
    public const string Name = "photos";

    public string Service => Name;

    public async Task<GoogleAccount?> ConnectedAccountAsync(CancellationToken cancellationToken = default)
    {
        if (tenant.Role != FamilyRole.Parent)
        {
            return null;
        }

        var connection = await db.GooglePhotosConnections.AsNoTracking()
            .Where(c => c.MembershipId == tenant.MembershipId && c.GoogleAccountId != null && c.GoogleAccountEmail != null)
            .Select(c => new { c.GoogleAccountId, c.GoogleAccountEmail })
            .SingleOrDefaultAsync(cancellationToken);
        return connection is null ? null : new GoogleAccount(connection.GoogleAccountId!, connection.GoogleAccountEmail!);
    }
}
