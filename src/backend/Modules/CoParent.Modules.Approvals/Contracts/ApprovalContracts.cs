namespace CoParent.Modules.Approvals.Contracts;

/// <summary>The kinds of change that need both parents' approval (ADR-0003). More arrive with calendar and memories.</summary>
public static class ChangeRequestTypes
{
    /// <summary>Adding a child to the family (ADR-0006).</summary>
    public const string ChildCreate = "ChildCreate";

    /// <summary>Changing a child's existing PIN (ADR-0006). Setting the first PIN and disabling access don't need it.</summary>
    public const string ChildPinChange = "ChildPinChange";

    /// <summary>A new parenting-time or holiday event (every active parent must approve).</summary>
    public const string CalendarCreate = "CalendarCreate";

    /// <summary>A new joint family event: always both parents, even before the co-parent joins.</summary>
    public const string JointEventCreate = "JointEventCreate";

    /// <summary>A change to a confirmed approval-gated event, including a parenting-time swap.</summary>
    public const string CalendarModify = "CalendarModify";

    /// <summary>Cancelling a confirmed approval-gated event.</summary>
    public const string CalendarCancel = "CalendarCancel";
}

/// <summary>
/// A proposal raised by a parent. The proposer's own approval is implied. <paramref name="Reason"/> is the proposer's
/// optional note to the other parent (e.g. why they ask for a swap): shown to parents in the app, never in email.
/// </summary>
public sealed record ChangeRequestProposal(
    string Type, string TargetType, Guid TargetId, string Summary, Guid ProposerMembershipId, Guid ProposerUserId, string? Reason = null)
{
    public const int ReasonMaxLength = 500;
}

/// <summary>
/// What a decided request is about, passed to the module that owns the target. <paramref name="DeclinedByParent"/> is
/// true only when a parent answered Decline, not when the request was withdrawn or expired, so the calendar can show a
/// declined request as declined (#199).
/// </summary>
public sealed record ApprovalTarget(Guid ChangeRequestId, Guid FamilyId, string TargetType, Guid TargetId, bool DeclinedByParent = false)
{
    /// <summary>
    /// True when a parent answered Maybe and the decision deadline passed unanswered (#757): the calendar shows it as
    /// "Expired — not confirmed". A request that expired after its 14-day lifetime without a Maybe just goes, as before.
    /// </summary>
    public bool ExpiredAfterMaybe { get; init; }
}

/// <summary>What a parent says when they answer Maybe (#757): why, and when they'll decide by.</summary>
public sealed record MaybeAnswer(string Reason, DateTimeOffset Deadline);

/// <summary>The notices a Maybe answer brings (#757). Each is sent once.</summary>
public enum MaybeNotice
{
    /// <summary>To the requester: the other parent answered Maybe.</summary>
    Maybe,

    /// <summary>To the parent who answered Maybe, 24 hours before their deadline.</summary>
    Reminder,

    /// <summary>To the requester: the Maybe became an approval.</summary>
    Accepted,

    /// <summary>To the requester: the Maybe became a decline.</summary>
    Declined,

    /// <summary>To both parents: the deadline passed without an answer.</summary>
    Expired,
}

/// <summary>
/// Implemented alongside <see cref="IApprovalTargetHandler"/> by a target that can take a Maybe answer (#757): an
/// invitation that needs the other parent's agreement or participation. Other types (a child, a PIN, a cancellation)
/// never offer Maybe. Its methods run inside the caller's unit of work and save their own changes.
/// </summary>
public interface IMaybeTarget
{
    string Type { get; }

    /// <summary>
    /// For each target that can take a Maybe, the latest its decision deadline may be (when the event starts), keyed by
    /// <see cref="ApprovalTarget.TargetId"/>. A target that can't (for example, a repeating schedule) is left out. Loads
    /// them all at once, so the approvals inbox costs one query per target type, not one per request.
    /// </summary>
    Task<IReadOnlyDictionary<Guid, DateTimeOffset>> MaybeDeadlineLimitsAsync(
        IReadOnlyCollection<ApprovalTarget> targets, CancellationToken cancellationToken);

    /// <summary>Shows the Maybe, its reason and deadline on both parents' calendars. Deciding the request clears it.</summary>
    Task MarkMaybeAsync(ApprovalTarget target, MaybeAnswer answer, CancellationToken cancellationToken);

    /// <summary>Adds an in-app notice for each recipient.</summary>
    Task NotifyAsync(ApprovalTarget target, MaybeNotice notice, IReadOnlyCollection<Guid> recipientMembershipIds, CancellationToken cancellationToken);
}

/// <summary>Raises change requests. Called inside the caller's unit of work, so the request commits with the change.</summary>
public interface IChangeRequests
{
    Task<Guid> ProposeAsync(ChangeRequestProposal proposal, CancellationToken cancellationToken = default);
}

/// <summary>
/// Implemented by the module that owns a target type. <see cref="ApplyAsync"/> and <see cref="RejectAsync"/> run in
/// the same transaction as the deciding vote, and must save their own changes.
/// </summary>
public interface IApprovalTargetHandler
{
    string Type { get; }

    /// <summary>
    /// The fewest approvals that resolve a request, even if the family has fewer parents yet. Adding a child needs 2:
    /// it waits for the co-parent to join and approve (ADR-0006).
    /// </summary>
    int MinimumApprovals { get; }

    Task ApplyAsync(ApprovalTarget target, CancellationToken cancellationToken);

    Task RejectAsync(ApprovalTarget target, CancellationToken cancellationToken);
}

/// <summary>
/// Thrown by <see cref="IApprovalTargetHandler.ApplyAsync"/> when the change can no longer be made as approved (for
/// example, the parent with the children became unavailable while the request waited). Nothing is saved, the request
/// stays pending, and the approver sees <see cref="Exception.Message"/>.
/// </summary>
public sealed class ApprovalRefusedException(string message) : Exception(message);

/// <summary>Who may decide: implemented by Families, so Approvals needn't depend on it.</summary>
public interface IApprovalParticipants
{
    Task<int> CountActiveParentsAsync(CancellationToken cancellationToken = default);
}

public sealed class ApprovalOptions
{
    public const string Section = "Approvals";

    /// <summary>How long a request may wait for an answer before it expires (AP-06). Expiring counts as "not approved".</summary>
    public TimeSpan RequestLifetime { get; set; } = TimeSpan.FromDays(14);

    /// <summary>
    /// How often the expiry check runs. Maybe answers (#757) are reminded and expired by it, so it runs every few
    /// minutes; a decision after the deadline is refused at once, whenever the check last ran.
    /// </summary>
    public TimeSpan CheckInterval { get; set; } = TimeSpan.FromMinutes(5);
}

/// <summary>
/// Expires requests that waited longer than <see cref="ApprovalOptions.RequestLifetime"/> (AP-06), and Maybe answers
/// whose decision deadline passed (#757). Runs in the background, with no client session.
/// </summary>
public interface IRequestExpiry
{
    /// <summary>Returns how many requests expired.</summary>
    Task<int> ExpireAsync(DateTimeOffset now, CancellationToken cancellationToken = default);

    /// <summary>Reminds each parent who answered Maybe, once, 24 hours before their deadline (#757). Returns how many.</summary>
    Task<int> RemindAsync(DateTimeOffset now, CancellationToken cancellationToken = default);
}
