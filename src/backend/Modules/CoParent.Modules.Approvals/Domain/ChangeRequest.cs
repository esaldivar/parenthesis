using CoParent.Modules.Approvals.Contracts;
using CoParent.SharedKernel.Domain;

namespace CoParent.Modules.Approvals.Domain;

internal enum ChangeRequestStatus
{
    Pending,
    Approved,
    Rejected,
    Withdrawn,

    /// <summary>Not answered in time (AP-06); treated like a rejection.</summary>
    Expired,
}

internal enum Decision
{
    Approve,
    Reject,
}

/// <summary>
/// A PR-style proposal that needs the parents' agreement (ADR-0003). The proposer's approval is implied; any rejection
/// resolves it; it's applied once enough parents approve.
/// </summary>
internal sealed class ChangeRequest : Entity, IFamilyScoped
{
    public const int SummaryMaxLength = 200;

    public const int ReasonMaxLength = ChangeRequestProposal.ReasonMaxLength;

    public Guid FamilyId { get; init; }

    public required string Type { get; init; }

    public required string TargetType { get; init; }

    public Guid TargetId { get; init; }

    public required string Summary { get; init; }

    public Guid ProposerMembershipId { get; init; }

    /// <summary>The proposer's optional note, e.g. "I have a work obligation that weekend."</summary>
    public string? Reason { get; init; }

    public ChangeRequestStatus Status { get; private set; } = ChangeRequestStatus.Pending;

    public DateTimeOffset CreatedAt { get; init; }

    public DateTimeOffset? ResolvedAt { get; private set; }

    /// <summary>PostgreSQL xmin: two parents deciding at once can't both resolve it.</summary>
    public uint Version { get; private set; }

    public List<ApprovalDecision> Decisions { get; } = [];

    /// <summary>The parent who answered Maybe (#757), while they decide. At most one Maybe per request.</summary>
    public Guid? MaybeByMembershipId { get; private set; }

    /// <summary>Why they can't answer yet (required with Maybe).</summary>
    public string? MaybeReason { get; private set; }

    /// <summary>When they answered Maybe.</summary>
    public DateTimeOffset? MaybeAt { get; private set; }

    /// <summary>
    /// The answer is due by then (#757): chosen by the parent who answered Maybe, in the future and before the event
    /// starts. Unanswered by then, the request expires on the server as "Expired — not confirmed".
    /// </summary>
    public DateTimeOffset? DecisionDeadline { get; private set; }

    /// <summary>When to remind them: 24 hours before the deadline, or null when the deadline was closer than that.</summary>
    public DateTimeOffset? ReminderDueAt { get; private set; }

    /// <summary>Set with the reminder's notice, in the same transaction, so a reminder is never sent twice.</summary>
    public DateTimeOffset? ReminderSentAt { get; private set; }

    public bool IsTentative => MaybeByMembershipId is not null;

    /// <summary>How long before the deadline the reminder goes out (#757).</summary>
    public static readonly TimeSpan ReminderLead = TimeSpan.FromHours(24);

    public const int MaybeReasonMaxLength = 500;

    public void MarkMaybe(Guid membershipId, string reason, DateTimeOffset deadline, DateTimeOffset now)
    {
        MaybeByMembershipId = membershipId;
        MaybeReason = reason;
        MaybeAt = now;
        DecisionDeadline = deadline;
        // Only when the reminder can still come a full day before the deadline ("when sufficient time remains").
        ReminderDueAt = deadline - ReminderLead >= now ? deadline - ReminderLead : null;
    }

    public void MarkReminded(DateTimeOffset now) => ReminderSentAt = now;

    /// <summary>The proposer counts as an approval.</summary>
    public int Approvals => 1 + Decisions.Count(d => d.Decision == Decision.Approve);

    public void Resolve(ChangeRequestStatus status, DateTimeOffset now)
    {
        Status = status;
        ResolvedAt = now;
    }
}

internal sealed class ApprovalDecision : Entity
{
    public Guid ChangeRequestId { get; init; }

    public Guid DeciderMembershipId { get; init; }

    public Decision Decision { get; init; }

    public DateTimeOffset DecidedAt { get; init; }

    /// <summary>Optional, e.g. "Can we do Saturday instead?" (AP-05).</summary>
    public string? Comment { get; init; }

    public const int CommentMaxLength = 500;
}
