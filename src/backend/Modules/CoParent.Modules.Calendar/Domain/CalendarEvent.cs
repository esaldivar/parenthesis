using CoParent.SharedKernel.Domain;

namespace CoParent.Modules.Calendar.Domain;

/// <summary>Calendar categories (docs/design/CALENDAR_DECISIONS.md, the dashboard's calendar key).</summary>
internal enum EventCategory
{
    /// <summary>Who has the children. Needs both parents (ADR-0003).</summary>
    ParentingTime,

    /// <summary>A joint family event both parents attend. Always needs both parents, even before the co-parent joins.</summary>
    Joint,

    School,
    Medical,
    Dental,
    Activity,
    Birthday,

    /// <summary>Needs both parents.</summary>
    Holiday,

    /// <summary>A parent's own unavailable time. Visible to both; its notes are private to that parent.</summary>
    Unavailable,

    Other,
}

/// <summary>A change to a confirmed event that waits for the other parent ("Confirmed · change pending").</summary>
internal enum PendingChange
{
    None,
    Modify,
    Cancel,
}

internal enum EventStatus
{
    PendingApproval,
    Confirmed,
    Rejected,
    Cancelled,
}

/// <summary>An event on the family calendar. Activities never change parenting time.</summary>
internal sealed class CalendarEvent : Entity, IFamilyScoped
{
    public const int TitleMaxLength = 120;
    public const int LocationMaxLength = 200;
    public const int NotesMaxLength = 1000;
    public const int MaybeReasonMaxLength = 500;

    public Guid FamilyId { get; init; }

    public required string Title { get; set; }

    public EventCategory Category { get; init; }

    public DateTimeOffset StartsAt { get; set; }

    public DateTimeOffset EndsAt { get; set; }

    public bool AllDay { get; set; }

    public string? Location { get; set; }

    /// <summary>For Unavailable events, shown only to the owner (CALENDAR_DECISIONS.md).</summary>
    public string? Notes { get; set; }

    public EventStatus Status { get; set; }

    /// <summary>ParentingTime only: the parent who has the children.</summary>
    public Guid? CaregiverMembershipId { get; set; }

    public Guid OwnerMembershipId { get; init; }

    /// <summary>Auto-confirmed while the family had one parent (architecture decision 7); shown so the co-parent can review it.</summary>
    public bool ConfirmedBeforeCoParentJoined { get; set; }

    /// <summary>
    /// A parent declined this proposed event (#199): it shows to both parents as Declined until its dates pass or each
    /// removes it from their own calendar. False when a request was withdrawn or expired; those just go.
    /// </summary>
    public bool DeclinedByParent { get; set; }

    /// <summary>
    /// A parent answered Maybe and the decision deadline passed unanswered (#757): it shows to both parents as
    /// "Expired — not confirmed" until its dates pass or each removes it, like a declined request, and is never on the
    /// schedule. Reopening it takes a new invitation.
    /// </summary>
    public bool ExpiredUnconfirmed { get; set; }

    /// <summary>While the request waits on a Maybe answer (#757): why the other parent can't answer yet.</summary>
    public string? MaybeReason { get; private set; }

    /// <summary>While the request waits on a Maybe answer: when it's due. Both parents see it; children never do.</summary>
    public DateTimeOffset? MaybeDeadline { get; private set; }

    public void MarkMaybe(string reason, DateTimeOffset deadline) => (MaybeReason, MaybeDeadline) = (reason, deadline);

    public void ClearMaybe() => (MaybeReason, MaybeDeadline) = (null, null);

    public DateTimeOffset CreatedAt { get; init; }

    /// <summary>The repeating series this date belongs to (#193), if any. Each date is still its own event.</summary>
    public Guid? SeriesId { get; init; }

    /// <summary>PostgreSQL xmin.</summary>
    public uint Version { get; private set; }

    public List<EventChild> Children { get; } = [];

    public PendingChange PendingChange { get; private set; }

    /// <summary>The proposed values while <see cref="PendingChange"/> is Modify. The event keeps its current values until then.</summary>
    public ProposedTimes? Proposed { get; private set; }

    public void ProposeModify(ProposedTimes proposed) => (PendingChange, Proposed) = (PendingChange.Modify, proposed);

    public void ProposeCancel() => (PendingChange, Proposed) = (PendingChange.Cancel, null);

    public void ClearPendingChange()
    {
        (PendingChange, Proposed) = (PendingChange.None, null);
        ClearMaybe();
    }

    /// <summary>Applies a change (directly, or once approved).</summary>
    public void Apply(ProposedTimes change)
    {
        Title = change.Title;
        StartsAt = change.StartsAt;
        EndsAt = change.EndsAt;
        AllDay = change.AllDay;
        Location = change.Location;
        CaregiverMembershipId = change.CaregiverMembershipId;
        ClearPendingChange();
    }

    public ProposedTimes Current() => new(Title, StartsAt, EndsAt, AllDay, Location, CaregiverMembershipId);

    /// <summary>Categories where both parents must agree (architecture §4 defaults). The rest are confirmed at once.</summary>
    public static bool NeedsApproval(EventCategory category) =>
        category is EventCategory.ParentingTime or EventCategory.Holiday or EventCategory.Joint;
}

/// <summary>Which children an event is about.</summary>
internal sealed class EventChild : IFamilyScoped
{
    public Guid FamilyId { get; init; }

    public Guid EventId { get; init; }

    public Guid ChildProfileId { get; init; }
}

/// <summary>
/// A parent removed a declined request from their own calendar (#199). Only that parent's view changes: the co-parent
/// still sees it, and the approvals history keeps the decision either way.
/// </summary>
internal sealed class EventDismissal : IFamilyScoped
{
    public Guid FamilyId { get; init; }

    public Guid EventId { get; init; }

    public Guid MembershipId { get; init; }

    public DateTimeOffset DismissedAt { get; init; }
}

/// <summary>The editable "material" fields of an event: what a change request proposes (before → after).</summary>
internal sealed record ProposedTimes(
    string Title, DateTimeOffset StartsAt, DateTimeOffset EndsAt, bool AllDay, string? Location, Guid? CaregiverMembershipId);
