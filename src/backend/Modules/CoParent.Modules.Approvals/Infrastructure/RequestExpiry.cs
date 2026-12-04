using CoParent.Infrastructure.Tenancy;
using CoParent.Modules.Approvals.Contracts;
using CoParent.Modules.Approvals.Domain;
using CoParent.Modules.Approvals.Infrastructure.Persistence;
using CoParent.SharedKernel.Auditing;
using CoParent.SharedKernel.Persistence;
using CoParent.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace CoParent.Modules.Approvals.Infrastructure;

/// <summary>
/// Expires pending requests older than the configured lifetime, or past a Maybe answer's decision deadline (#757), and
/// sends the 24-hour Maybe reminders. Each request is handled in its own family's tenant and unit of work. Expiring is
/// exactly like a rejection: the owning module discards the proposal (a pending child isn't created, a proposed change
/// is dropped, the event keeps its values), so an expiry never changes confirmed parenting time or cancels an event.
/// </summary>
internal sealed partial class RequestExpiry(IServiceScopeFactory scopes, IOptions<ApprovalOptions> options, ILogger<RequestExpiry> logger)
    : IRequestExpiry
{
    private const int BatchSize = 100;

    public async Task<int> ExpireAsync(DateTimeOffset now, CancellationToken cancellationToken = default)
    {
        var cutoff = now - options.Value.RequestLifetime;
        // A Maybe answer (#757) has its own deadline instead of the lifetime: it expires when that passes.
        var due = await DueAsync(
            r => (r.DecisionDeadline == null && r.CreatedAt < cutoff) || (r.DecisionDeadline != null && r.DecisionDeadline <= now),
            cancellationToken);

        var expired = 0;
        foreach (var (id, familyId) in due)
        {
            var done = await InFamilyAsync(id, familyId, async (request, handler, services, ct) =>
            {
                var afterMaybe = request.IsTentative;
                var target = new ApprovalTarget(request.Id, familyId, request.TargetType, request.TargetId) { ExpiredAfterMaybe = afterMaybe };
                request.Resolve(ChangeRequestStatus.Expired, now);
                await handler.RejectAsync(target, ct);
                if (afterMaybe && MaybeTarget(services, request) is { } maybe)
                {
                    // Both parents learn it expired; each notice is added once, with the status change that guards it.
                    await maybe.NotifyAsync(target, MaybeNotice.Expired, [request.ProposerMembershipId, request.MaybeByMembershipId!.Value], ct);
                }

                return afterMaybe ? "change_request.expired_after_maybe" : "change_request.expired";
            }, cancellationToken);
            expired += done ? 1 : 0;
        }

        if (expired > 0)
        {
            LogExpired(expired);
        }

        return expired;
    }

    public async Task<int> RemindAsync(DateTimeOffset now, CancellationToken cancellationToken = default)
    {
        var due = await DueAsync(
            r => r.ReminderDueAt != null && r.ReminderDueAt <= now && r.ReminderSentAt == null && r.DecisionDeadline > now,
            cancellationToken);

        var reminded = 0;
        foreach (var (id, familyId) in due)
        {
            var done = await InFamilyAsync(id, familyId, async (request, _, services, ct) =>
            {
                if (request.ReminderSentAt is not null || request.DecisionDeadline <= now || MaybeTarget(services, request) is not { } maybe)
                {
                    return null;
                }

                request.MarkReminded(now);
                await maybe.NotifyAsync(
                    new ApprovalTarget(request.Id, familyId, request.TargetType, request.TargetId),
                    MaybeNotice.Reminder,
                    [request.MaybeByMembershipId!.Value],
                    ct);
                return "change_request.maybe_reminded";
            }, cancellationToken);
            reminded += done ? 1 : 0;
        }

        return reminded;
    }

    private static IMaybeTarget? MaybeTarget(IServiceProvider services, ChangeRequest request) =>
        services.GetServices<IMaybeTarget>().SingleOrDefault(t => t.Type == request.Type);

    /// <summary>Pending requests matching <paramref name="filter"/> across every family, oldest first.</summary>
    private async Task<List<(Guid Id, Guid FamilyId)>> DueAsync(
        System.Linq.Expressions.Expression<Func<ChangeRequest, bool>> filter, CancellationToken cancellationToken)
    {
        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApprovalsDbContext>();
        return (await db.ChangeRequests
                .IgnoreQueryFilters([TenantContext.QueryFilterName])
                .Where(r => r.Status == ChangeRequestStatus.Pending)
                .Where(filter)
                .OrderBy(r => r.CreatedAt)
                .Take(BatchSize)
                .Select(r => new { r.Id, r.FamilyId })
                .ToListAsync(cancellationToken))
            .Select(r => (r.Id, r.FamilyId))
            .ToList();
    }

    /// <summary>
    /// Runs <paramref name="work"/> on one pending request in its own family's tenant and unit of work, and audits it.
    /// The work returns the audit action, or null to change nothing. Returns whether it ran: a parent answering at the
    /// same moment wins (the request's row version), so nothing is done twice.
    /// </summary>
    private async Task<bool> InFamilyAsync(
        Guid id,
        Guid familyId,
        Func<ChangeRequest, IApprovalTargetHandler, IServiceProvider, CancellationToken, Task<string?>> work,
        CancellationToken cancellationToken)
    {
        using var scope = scopes.CreateScope();
        var services = scope.ServiceProvider;
        services.GetRequiredService<TenantContext>().Resolve(familyId, Guid.Empty, FamilyRole.Parent);
        var db = services.GetRequiredService<ApprovalsDbContext>();
        var request = await db.ChangeRequests.SingleAsync(r => r.Id == id, cancellationToken);
        if (request.Status != ChangeRequestStatus.Pending)
        {
            return false;
        }

        var handler = services.GetServices<IApprovalTargetHandler>().Single(h => h.Type == request.Type);
        var ran = false;
        try
        {
            await services.GetRequiredService<IUnitOfWork>().ExecuteAsync(async ct =>
            {
                var action = await work(request, handler, services, ct);
                if (action is null)
                {
                    return;
                }

                await db.SaveChangesAsync(ct);
                await services.GetRequiredService<IAuditLog>().RecordAsync(new AuditEntry(familyId, null, action, "change_request", request.Id), ct);
                ran = true;
            }, cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            // A parent answered it at the same moment; their answer stands.
        }

        return ran;
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Expired {Count} unanswered change requests")]
    private partial void LogExpired(int count);
}

/// <summary>Runs <see cref="RequestExpiry"/> on a timer.</summary>
internal sealed partial class RequestExpiryWorker(
    RequestExpiry expiry, IOptions<ApprovalOptions> options, TimeProvider clock, ILogger<RequestExpiryWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(options.Value.CheckInterval, clock);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                var now = clock.GetUtcNow();
                await expiry.RemindAsync(now, stoppingToken);
                await expiry.ExpireAsync(now, stoppingToken);
            }
#pragma warning disable CA1031 // The worker must keep running; the next tick retries.
            catch (Exception exception) when (exception is not OperationCanceledException)
#pragma warning restore CA1031
            {
                LogFailed(exception);
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "The request expiry check failed")]
    private partial void LogFailed(Exception exception);
}
