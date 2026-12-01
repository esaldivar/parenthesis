using CoParent.SharedKernel.Domain;

namespace CoParent.Modules.Calendar.Domain;

internal enum CalendarNoticeKind
{
    Added,
    Updated,
    Cancelled,

    /// <summary>To the requester: the other parent answered Maybe (#757).</summary>
    Maybe,

    /// <summary>To the parent who answered Maybe: their decision is due in 24 hours.</summary>
    MaybeReminder,

    /// <summary>To the requester: a Maybe became an approval.</summary>
    MaybeAccepted,

    /// <summary>To the requester: a Maybe became a decline.</summary>
    MaybeDeclined,

    /// <summary>To both parents: the deadline passed unanswered, so it isn't confirmed.</summary>
    MaybeExpired,
}

internal sealed class CalendarNotice : IFamilyScoped
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public Guid FamilyId { get; init; }
    public Guid RecipientMembershipId { get; init; }
    public Guid EventId { get; init; }
    public CalendarNoticeKind Kind { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset? SeenAt { get; set; }
}
