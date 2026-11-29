using CoParent.Modules.Approvals.Contracts;
using CoParent.Modules.Approvals.Domain;
using CoParent.Modules.Approvals.Infrastructure.Persistence;
using CoParent.SharedKernel.Auditing;
using CoParent.SharedKernel.Persistence;
using CoParent.SharedKernel.Security;
using CoParent.SharedKernel.Tenancy;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;

namespace CoParent.Modules.Approvals.Endpoints;

internal sealed record DecisionRequest(string? Comment);

/// <summary>A Maybe answer (#757): why, and the decision deadline the answering parent chooses.</summary>
internal sealed record MaybeRequest(string? Reason, DateTimeOffset? Deadline);

/// <summary>
/// A Maybe answer while it waits (#757): who answered, why, and when they'll decide by. <paramref name="ReminderDue"/>
/// is false when the deadline was too close for a 24-hour reminder.
/// </summary>
internal sealed record MaybeView(Guid MembershipId, string Reason, DateTimeOffset Deadline, DateTimeOffset AnsweredAt, bool ReminderDue);

internal sealed record DecisionView(Guid DeciderMembershipId, string Decision, string? Comment, DateTimeOffset DecidedAt);

internal sealed record ChangeRequestView(
    Guid Id,
    string Type,
    string TargetType,
    Guid TargetId,
    string Summary,
    string? Reason,
    string Status,
    Guid ProposerMembershipId,
    DateTimeOffset CreatedAt,
    int Approvals,
    int RequiredApprovals,
    bool CanDecide,
    bool ProposedByYou,
    DateTimeOffset? ResolvedAt,
    IReadOnlyList<DecisionView> Decisions,
    MaybeView? Maybe = null,
    bool CanMaybe = false,
    DateTimeOffset? MaybeDeadlineLimit = null);

/// <summary>The approvals inbox and decisions (ADR-0003). Parents only; children never see approvals.</summary>
internal static class ApprovalEndpoints
{
    public static void Map(IEndpointRouteBuilder family)
    {
        var approvals = family.MapGroup("/approvals").WithTags("Approvals");
        approvals.MapGet("/", ListPendingAsync);
        approvals.MapPost(
            "/{requestId:guid}/approve",
            (Guid requestId, DecisionRequest? body, [AsParameters] DecisionServices s, CancellationToken ct) =>
                DecideAsync(requestId, Decision.Approve, body?.Comment, s, ct));
        approvals.MapPost(
            "/{requestId:guid}/reject",
            (Guid requestId, DecisionRequest? body, [AsParameters] DecisionServices s, CancellationToken ct) =>
                DecideAsync(requestId, Decision.Reject, body?.Comment, s, ct));
        approvals.MapPost("/{requestId:guid}/maybe", MaybeAsync);
        approvals.MapPost("/{requestId:guid}/withdraw", WithdrawAsync);
    }

    /// <summary>The inbox: pending requests (default), or <c>?view=history</c> for the 50 most recently decided.</summary>
    private static async Task<Results<Ok<List<ChangeRequestView>>, ForbidHttpResult>> ListPendingAsync(
        string? view,
        ITenantContext tenant,
        ApprovalsDbContext db,
        IEnumerable<IApprovalTargetHandler> handlers,
        IApprovalParticipants participants,
        IEnumerable<IMaybeTarget> maybeTargets,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (tenant.Role != FamilyRole.Parent)
        {
            return TypedResults.Forbid();
        }

        var parents = await participants.CountActiveParentsAsync(cancellationToken);
        var pending = view == "history"
            ? await db.ChangeRequests
                .Where(r => r.Status != ChangeRequestStatus.Pending)
                .OrderByDescending(r => r.ResolvedAt)
                .Take(50)
                .ToListAsync(cancellationToken)
            : await db.ChangeRequests
                .Where(r => r.Status == ChangeRequestStatus.Pending)
                .OrderBy(r => r.CreatedAt)
                .ToListAsync(cancellationToken);
        var limits = await MaybeLimitsAsync(pending, tenant.MembershipId, maybeTargets, clock.GetUtcNow(), cancellationToken);
        return TypedResults.Ok(pending
            .Select(r => View(r, tenant.MembershipId, Required(r, handlers, parents), limits.TryGetValue(r.Id, out var limit) ? limit : null))
            .ToList());
    }

    private static async Task<Results<Ok<ChangeRequestView>, NotFound, ValidationProblem, ProblemHttpResult, ForbidHttpResult>> DecideAsync(
        Guid requestId, Decision decision, string? comment, DecisionServices s, CancellationToken cancellationToken)
    {
        if (s.Tenant.Role != FamilyRole.Parent)
        {
            return TypedResults.Forbid();
        }

        comment = string.IsNullOrWhiteSpace(comment) ? null : comment.Trim();
        if (comment?.Length > ApprovalDecision.CommentMaxLength)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["comment"] = [$"Keep the comment under {ApprovalDecision.CommentMaxLength} characters."],
            });
        }

        var request = await s.Db.ChangeRequests.SingleOrDefaultAsync(r => r.Id == requestId, cancellationToken);
        if (request is null)
        {
            return TypedResults.NotFound();
        }

        var now = s.Clock.GetUtcNow();
        if (CantAnswer(request, s.Tenant.MembershipId, now) is { } cantAnswer)
        {
            return cantAnswer;
        }

        var handler = s.Handlers.Single(h => h.Type == request.Type);
        var parents = await s.Participants.CountActiveParentsAsync(cancellationToken);
        var userId = s.Http.User.GetUserId();
        var target = new ApprovalTarget(request.Id, request.FamilyId, request.TargetType, request.TargetId);

        try
        {
            await s.UnitOfWork.ExecuteAsync(async ct =>
            {
                // Added through the DbSet: ids are generated up front, so via the navigation EF would treat it as an
                // existing row. Relationship fix-up still adds it to request.Decisions.
                s.Db.Decisions.Add(new ApprovalDecision
                {
                    ChangeRequestId = request.Id,
                    DeciderMembershipId = s.Tenant.MembershipId,
                    Decision = decision,
                    DecidedAt = now,
                    Comment = comment,
                });

                if (decision == Decision.Reject)
                {
                    request.Resolve(ChangeRequestStatus.Rejected, now);
                    await handler.RejectAsync(target with { DeclinedByParent = true }, ct);
                }
                else if (request.Approvals >= Required(request, s.Handlers, parents))
                {
                    request.Resolve(ChangeRequestStatus.Approved, now);
                    await handler.ApplyAsync(target, ct);
                }

                // A Maybe answered for good: the requester hears the final decision (#757).
                if (request.IsTentative && request.Status != ChangeRequestStatus.Pending
                    && s.MaybeTargets.SingleOrDefault(t => t.Type == request.Type) is { } maybe)
                {
                    var notice = request.Status == ChangeRequestStatus.Approved ? MaybeNotice.Accepted : MaybeNotice.Declined;
                    await maybe.NotifyAsync(target, notice, [request.ProposerMembershipId], ct);
                }

                await s.Db.SaveChangesAsync(ct);
                var action = decision == Decision.Reject ? "change_request.rejected" : "change_request.approved";
                await s.Audit.RecordAsync(new AuditEntry(request.FamilyId, userId, action, "change_request", request.Id), ct);
            }, cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return TypedResults.Problem(
                title: "Someone else just answered this request.", detail: "Refresh to see its current state.", statusCode: StatusCodes.Status409Conflict);
        }
        catch (ApprovalRefusedException refused)
        {
            // The whole unit of work rolled back: the request is still pending and this answer wasn't recorded.
            return TypedResults.Problem(
                title: "This can't be approved as it is now.", detail: refused.Message, statusCode: StatusCodes.Status409Conflict);
        }

        return TypedResults.Ok(View(request, s.Tenant.MembershipId, Required(request, s.Handlers, parents)));
    }

    /// <summary>
    /// Maybe (#757): the deciding parent can't answer yet. It needs a reason and a decision deadline in the future and
    /// before the event starts. The request stays pending and keeps its Accept and Decline; the requester is told, the
    /// answering parent is reminded 24 hours before the deadline, and unanswered by then it expires on the server.
    /// Only invitations that need agreement take it (see <see cref="IMaybeTarget"/>), and only once per request.
    /// </summary>
    private static async Task<Results<Ok<ChangeRequestView>, NotFound, ValidationProblem, ProblemHttpResult, ForbidHttpResult>> MaybeAsync(
        Guid requestId, MaybeRequest? body, [AsParameters] DecisionServices s, CancellationToken cancellationToken)
    {
        if (s.Tenant.Role != FamilyRole.Parent)
        {
            return TypedResults.Forbid();
        }

        if (MaybeErrors(body) is { } errors)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var request = await s.Db.ChangeRequests.SingleOrDefaultAsync(r => r.Id == requestId, cancellationToken);
        if (request is null)
        {
            return TypedResults.NotFound();
        }

        var now = s.Clock.GetUtcNow();
        if (CantAnswer(request, s.Tenant.MembershipId, now) is { } refused)
        {
            return refused;
        }

        if (request.IsTentative)
        {
            return TypedResults.Problem(
                title: "Maybe has already been answered on this request.",
                detail: "Accept or decline it before the deadline.",
                statusCode: StatusCodes.Status409Conflict);
        }

        var maybe = s.MaybeTargets.SingleOrDefault(t => t.Type == request.Type);
        var target = new ApprovalTarget(request.Id, request.FamilyId, request.TargetType, request.TargetId);
        var limit = maybe is not null
            && (await maybe.MaybeDeadlineLimitsAsync([target], cancellationToken)).TryGetValue(request.TargetId, out var found)
                ? found
                : (DateTimeOffset?)null;
        if (maybe is null || limit is null)
        {
            return TypedResults.Problem(
                title: "Maybe isn't available for this request.",
                detail: "Accept or decline it.",
                statusCode: StatusCodes.Status409Conflict);
        }

        var reason = body!.Reason!.Trim();
        var deadline = body.Deadline!.Value.ToUniversalTime();
        if (deadline <= now || deadline >= limit)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["deadline"] = ["Choose a time in the future and before the event starts."],
            });
        }

        try
        {
            await s.UnitOfWork.ExecuteAsync(async ct =>
            {
                request.MarkMaybe(s.Tenant.MembershipId, reason, deadline, now);
                await maybe.MarkMaybeAsync(target, new MaybeAnswer(reason, deadline), ct);
                await maybe.NotifyAsync(target, MaybeNotice.Maybe, [request.ProposerMembershipId], ct);
                await s.Db.SaveChangesAsync(ct);
                await s.Audit.RecordAsync(
                    new AuditEntry(request.FamilyId, s.Http.User.GetUserId(), "change_request.maybe", "change_request", request.Id), ct);
            }, cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return TypedResults.Problem(
                title: "Someone else just answered this request.", detail: "Refresh to see its current state.", statusCode: StatusCodes.Status409Conflict);
        }

        var parents = await s.Participants.CountActiveParentsAsync(cancellationToken);
        return TypedResults.Ok(View(request, s.Tenant.MembershipId, Required(request, s.Handlers, parents)));
    }

    /// <summary>A Maybe needs a reason (up to the limit) and a deadline; null when both are there.</summary>
    private static Dictionary<string, string[]>? MaybeErrors(MaybeRequest? body)
    {
        var reason = body?.Reason?.Trim();
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrEmpty(reason))
        {
            errors["reason"] = ["Say why you can't answer yet."];
        }
        else if (reason.Length > ChangeRequest.MaybeReasonMaxLength)
        {
            errors["reason"] = [$"Keep the reason under {ChangeRequest.MaybeReasonMaxLength} characters."];
        }

        if (body?.Deadline is null)
        {
            errors["deadline"] = ["Choose when you'll decide by."];
        }

        return errors.Count > 0 ? errors : null;
    }

    /// <summary>
    /// Why this parent can't answer the request now, or null: it's decided, they've answered (proposing counts), or a
    /// Maybe's deadline passed (#757). The server expires that shortly; an answer after the deadline never counts.
    /// </summary>
    private static ProblemHttpResult? CantAnswer(ChangeRequest request, Guid membershipId, DateTimeOffset now)
    {
        if (request.Status != ChangeRequestStatus.Pending)
        {
            return TypedResults.Problem(title: "This request has already been decided.", statusCode: StatusCodes.Status409Conflict);
        }

        if (request.ProposerMembershipId == membershipId || request.Decisions.Any(d => d.DeciderMembershipId == membershipId))
        {
            return TypedResults.Problem(
                title: "You've already given your answer on this request.",
                detail: "Proposing counts as your approval. The other parent decides.",
                statusCode: StatusCodes.Status409Conflict);
        }

        return request.DecisionDeadline <= now
            ? TypedResults.Problem(
                title: "The decision deadline has passed.",
                detail: "This request expired without an answer. A new invitation is needed to reopen it.",
                statusCode: StatusCodes.Status409Conflict)
            : null;
    }

    /// <summary>
    /// For each request this parent can still answer Maybe on, the latest its deadline may be, keyed by request id.
    /// Each target type loads its limits in one query (Copilot review on #759): never one query per request.
    /// </summary>
    private static async Task<Dictionary<Guid, DateTimeOffset>> MaybeLimitsAsync(
        IReadOnlyList<ChangeRequest> requests, Guid membershipId, IEnumerable<IMaybeTarget> maybeTargets, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var limits = new Dictionary<Guid, DateTimeOffset>();
        var open = requests.Where(r => r.Status == ChangeRequestStatus.Pending && !r.IsTentative && r.ProposerMembershipId != membershipId
            && r.Decisions.All(d => d.DeciderMembershipId != membershipId));
        foreach (var byType in open.GroupBy(r => r.Type))
        {
            if (maybeTargets.SingleOrDefault(t => t.Type == byType.Key) is not { } maybe)
            {
                continue;
            }

            var found = await maybe.MaybeDeadlineLimitsAsync(
                byType.Select(r => new ApprovalTarget(r.Id, r.FamilyId, r.TargetType, r.TargetId)).ToList(), cancellationToken);
            foreach (var request in byType)
            {
                if (found.TryGetValue(request.TargetId, out var limit) && limit > now)
                {
                    limits[request.Id] = limit;
                }
            }
        }

        return limits;
    }

    /// <summary>The proposer can take a pending request back.</summary>
    private static async Task<Results<NoContent, NotFound, ProblemHttpResult>> WithdrawAsync(
        Guid requestId, [AsParameters] DecisionServices s, CancellationToken cancellationToken)
    {
        var request = await s.Db.ChangeRequests.SingleOrDefaultAsync(r => r.Id == requestId, cancellationToken);
        if (request is null || request.ProposerMembershipId != s.Tenant.MembershipId)
        {
            return TypedResults.NotFound();
        }

        if (request.Status != ChangeRequestStatus.Pending)
        {
            return TypedResults.Problem(title: "This request has already been decided.", statusCode: StatusCodes.Status409Conflict);
        }

        var handler = s.Handlers.Single(h => h.Type == request.Type);
        await s.UnitOfWork.ExecuteAsync(async ct =>
        {
            request.Resolve(ChangeRequestStatus.Withdrawn, s.Clock.GetUtcNow());
            await handler.RejectAsync(new ApprovalTarget(request.Id, request.FamilyId, request.TargetType, request.TargetId), ct);
            await s.Db.SaveChangesAsync(ct);
            await s.Audit.RecordAsync(
                new AuditEntry(request.FamilyId, s.Http.User.GetUserId(), "change_request.withdrawn", "change_request", request.Id), ct);
        }, cancellationToken);
        return TypedResults.NoContent();
    }

    /// <summary>Every active parent must approve, and never fewer than the target type's minimum.</summary>
    private static int Required(ChangeRequest request, IEnumerable<IApprovalTargetHandler> handlers, int parents) =>
        Math.Max(parents, handlers.Single(h => h.Type == request.Type).MinimumApprovals);

    private static ChangeRequestView View(ChangeRequest r, Guid membershipId, int required, DateTimeOffset? maybeLimit = null) => new(
        r.Id,
        r.Type,
        r.TargetType,
        r.TargetId,
        r.Summary,
        r.Reason,
        r.Status.ToString(),
        r.ProposerMembershipId,
        r.CreatedAt,
        r.Approvals,
        required,
        CanDecide: r.Status == ChangeRequestStatus.Pending
            && r.ProposerMembershipId != membershipId
            && r.Decisions.All(d => d.DeciderMembershipId != membershipId),
        ProposedByYou: r.ProposerMembershipId == membershipId,
        r.ResolvedAt,
        r.Decisions.OrderBy(d => d.DecidedAt)
            .Select(d => new DecisionView(d.DeciderMembershipId, d.Decision.ToString(), d.Comment, d.DecidedAt))
            .ToList(),
        r.MaybeByMembershipId is { } by
            ? new MaybeView(by, r.MaybeReason!, r.DecisionDeadline!.Value, r.MaybeAt!.Value, r.ReminderDueAt is not null)
            : null,
        CanMaybe: maybeLimit is not null,
        MaybeDeadlineLimit: maybeLimit);
}

/// <summary>The services a decision needs, bound from DI in one parameter.</summary>
internal sealed record DecisionServices(
    HttpContext Http,
    ITenantContext Tenant,
    ApprovalsDbContext Db,
    IEnumerable<IApprovalTargetHandler> Handlers,
    IApprovalParticipants Participants,
    IUnitOfWork UnitOfWork,
    IAuditLog Audit,
    TimeProvider Clock,
    IEnumerable<IMaybeTarget> MaybeTargets);
