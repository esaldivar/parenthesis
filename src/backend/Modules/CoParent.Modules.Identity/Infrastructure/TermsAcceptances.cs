using CoParent.Modules.Identity.Domain;
using CoParent.Modules.Identity.Infrastructure.Persistence;
using CoParent.SharedKernel.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CoParent.Modules.Identity.Infrastructure;

/// <summary>
/// Creates a new account together with its Terms of Service acceptance (#878): both are saved in one transaction, so a
/// failure in either leaves no account behind, and an account never exists without the acceptance it was created with.
/// </summary>
internal sealed class TermsAcceptances(IdentityModuleDbContext db, IUnitOfWork unitOfWork, TimeProvider clock)
{
    /// <summary>
    /// Runs <paramref name="create"/>, which makes the account, and records its acceptance of <paramref name="version"/>,
    /// committing both or neither. When <paramref name="create"/> returns no user, everything it saved is rolled back and
    /// its result returned.
    /// </summary>
    /// <exception cref="TermsAcceptanceFailedException">The acceptance couldn't be saved; nothing was kept.</exception>
    /// <exception cref="AccountAlreadyExistsException">
    /// A concurrent request saved the same user name, email or external login first (a unique constraint refused this
    /// one); nothing was kept, and the caller can look up the account that won.
    /// </exception>
    public async Task<T> CreateAccountAsync<T>(string version, Func<Task<(AppUser? User, T Result)>> create, CancellationToken cancellationToken)
    {
        T result = default!;
        try
        {
            await unitOfWork.ExecuteAsync(async ct =>
            {
                AppUser? user;
                try
                {
                    (user, result) = await create();
                }
                catch (DbUpdateException exception) when (IsUniqueViolation(exception))
                {
                    throw new AccountAlreadyExistsException(exception);
                }

                if (user is null)
                {
                    throw new Declined();
                }

                db.Set<TermsAcceptance>().Add(new TermsAcceptance { UserId = user.Id, TermsVersion = version, AcceptedAt = clock.GetUtcNow() });
                try
                {
                    await db.SaveChangesAsync(ct);
                }
                catch (DbUpdateException exception)
                {
                    throw new TermsAcceptanceFailedException(exception);
                }
            }, cancellationToken);
        }
        catch (Exception exception) when (exception is Declined or TermsAcceptanceFailedException or AccountAlreadyExistsException)
        {
            // Rolled back: forget what this context tracked, so nothing from the attempt is saved later in the request.
            db.ChangeTracker.Clear();
            if (exception is not Declined)
            {
                throw;
            }
        }
        finally
        {
            // The unit of work's transaction is over: let go of it, so later queries in this request run on their own.
            await db.Database.UseTransactionAsync(null, CancellationToken.None);
        }

        return result;
    }

    /// <summary>PostgreSQL's unique_violation: Identity's own duplicate checks passed, but another request committed first.</summary>
    private static bool IsUniqueViolation(DbUpdateException exception) =>
        exception.InnerException is System.Data.Common.DbException { SqlState: "23505" };

    /// <summary>Rolls the transaction back when the account wasn't made.</summary>
    private sealed class Declined : Exception;
}

internal sealed class TermsAcceptanceFailedException(Exception inner)
    : Exception("The Terms of Service acceptance could not be saved.", inner);

internal sealed class AccountAlreadyExistsException(Exception inner)
    : Exception("Another request created this account first.", inner);
