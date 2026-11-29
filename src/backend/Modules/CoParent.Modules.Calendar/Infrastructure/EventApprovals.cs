using CoParent.Modules.Approvals.Contracts;
using CoParent.Modules.Calendar.Domain;
using CoParent.Modules.Calendar.Endpoints;
using CoParent.Modules.Calendar.Infrastructure.Persistence;
using CoParent.Modules.Families.Contracts;
using Microsoft.EntityFrameworkCore;

namespace CoParent.Modules.Calendar.Infrastructure;

/// <summary>
/// Confirms or rejects a proposed event once the parents decide (ADR-0003, AP-03). A single proposed event can take a
/// Maybe answer (#757); a repeating schedule can't.
/// </summary>
internal abstract class EventCreateHandler(CalendarDbContext db, IFamilyRoster roster, TimeProvider clock) : IApprovalTargetHandler, IMaybeTarget
{
    public abstract string Type { get; }

    public abstract int MinimumApprovals { get; }

    public Task ApplyAsync(ApprovalTarget target, CancellationToken cancellationToken) =>
        SetStatusAsync(target, EventStatus.Confirmed, cancellationToken);

    public Task RejectAsync(ApprovalTarget target, CancellationToken cancellationToken) =>
        SetStatusAsync(target, EventStatus.Rejected, cancellationToken);

    private async Task SetStatusAsync(ApprovalTarget target, EventStatus status, CancellationToken cancellationToken)
    {
        // A repeating parenting-time request covers every date of its series at once (#239).
        var events = target.TargetType == CalendarEndpoints.SeriesTarget
            ? await db.Events.Where(e => e.SeriesId == target.TargetId && e.Status == EventStatus.PendingApproval).ToListAsync(cancellationToken)
            : [await db.Events.SingleAsync(e => e.Id == target.TargetId, cancellationToken)];
        if (status == EventStatus.Confirmed)
        {
            await RefuseIfCaregiverUnavailableAsync(events, cancellationToken);
        }

        foreach (var calendarEvent in events)
        {
            calendarEvent.Status = status;
            // Only a parent's Decline shows on the calendar as declined (#199); a withdrawn or expired request just goes.
            calendarEvent.DeclinedByParent = status == EventStatus.Rejected && target.DeclinedByParent;
            // A Maybe left unanswered shows as "Expired — not confirmed" (#757), never on the schedule.
            calendarEvent.ExpiredUnconfirmed = status == EventStatus.Rejected && target.ExpiredAfterMaybe;
            calendarEvent.ClearMaybe();
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    /// <summary>A single proposed event's start; a repeating schedule takes no Maybe.</summary>
    public async Task<IReadOnlyDictionary<Guid, DateTimeOffset>> MaybeDeadlineLimitsAsync(
        IReadOnlyCollection<ApprovalTarget> targets, CancellationToken cancellationToken)
    {
        var ids = targets.Where(t => t.TargetType != CalendarEndpoints.SeriesTarget).Select(t => t.TargetId).Distinct().ToList();
        if (ids.Count == 0)
        {
            return new Dictionary<Guid, DateTimeOffset>();
        }

        return await db.Events
            .Where(e => ids.Contains(e.Id) && e.Status == EventStatus.PendingApproval)
            .ToDictionaryAsync(e => e.Id, e => e.StartsAt, cancellationToken);
    }

    public async Task MarkMaybeAsync(ApprovalTarget target, MaybeAnswer answer, CancellationToken cancellationToken)
    {
        var calendarEvent = await db.Events.SingleAsync(e => e.Id == target.TargetId, cancellationToken);
        calendarEvent.MarkMaybe(answer.Reason, answer.Deadline);
        await db.SaveChangesAsync(cancellationToken);
    }

    public Task NotifyAsync(ApprovalTarget target, MaybeNotice notice, IReadOnlyCollection<Guid> recipientMembershipIds, CancellationToken cancellationToken) =>
        MaybeNotices.AddAsync(db, clock, target, notice, recipientMembershipIds, cancellationToken);

    /// <summary>
    /// Parenting time is checked again as it's confirmed, under the caregiver's lock (#210): a parent can't have the
    /// children and be unavailable at once, however the time passed while the request waited. Every date of a
    /// repeating request is checked together (#239); if any clashes, none is confirmed.
    /// </summary>
    private async Task RefuseIfCaregiverUnavailableAsync(List<CalendarEvent> events, CancellationToken cancellationToken)
    {
        foreach (var dates in events
            .Where(e => e.Category == EventCategory.ParentingTime && e.CaregiverMembershipId is not null)
            .GroupBy(e => e.CaregiverMembershipId))
        {
            var refused = await CalendarEndpoints.RefusedUnderLockAsync(
                db, roster, EventCategory.ParentingTime, dates.Key, dates.Select(e => (e.StartsAt, e.EndsAt)).ToList(), cancellationToken);
            if (refused is not null)
            {
                throw new ApprovalRefusedException(refused.Values.First()[0]);
            }
        }
    }
}

internal sealed class CalendarCreateHandler(CalendarDbContext db, IFamilyRoster roster, TimeProvider clock) : EventCreateHandler(db, roster, clock)
{
    public override string Type => ChangeRequestTypes.CalendarCreate;

    public override int MinimumApprovals => 1;
}

internal sealed class JointEventCreateHandler(CalendarDbContext db, IFamilyRoster roster, TimeProvider clock) : EventCreateHandler(db, roster, clock)
{
    public override string Type => ChangeRequestTypes.JointEventCreate;

    public override int MinimumApprovals => 2;
}

/// <summary>
/// Applies or discards a proposed change to a confirmed event. The change can take a Maybe answer (#757); if it
/// expires, the change is dropped and the confirmed event, parenting time included, stays exactly as it was.
/// </summary>
internal sealed class CalendarModifyHandler(CalendarDbContext db, TimeProvider clock) : IApprovalTargetHandler, IMaybeTarget
{
    public string Type => ChangeRequestTypes.CalendarModify;

    public int MinimumApprovals => 1;

    public async Task ApplyAsync(ApprovalTarget target, CancellationToken cancellationToken)
    {
        var calendarEvent = await db.Events.SingleAsync(e => e.Id == target.TargetId, cancellationToken);
        if (calendarEvent.Proposed is { } proposed)
        {
            calendarEvent.Apply(proposed);
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task RejectAsync(ApprovalTarget target, CancellationToken cancellationToken)
    {
        var calendarEvent = await db.Events.SingleAsync(e => e.Id == target.TargetId, cancellationToken);
        calendarEvent.ClearPendingChange();
        await db.SaveChangesAsync(cancellationToken);
    }

    /// <summary>Before the event or the proposed time starts, whichever is first.</summary>
    public async Task<IReadOnlyDictionary<Guid, DateTimeOffset>> MaybeDeadlineLimitsAsync(
        IReadOnlyCollection<ApprovalTarget> targets, CancellationToken cancellationToken)
    {
        var ids = targets.Select(t => t.TargetId).Distinct().ToList();
        if (ids.Count == 0)
        {
            return new Dictionary<Guid, DateTimeOffset>();
        }

        var changes = await db.Events
            .Where(e => ids.Contains(e.Id) && e.Status == EventStatus.Confirmed && e.PendingChange == PendingChange.Modify)
            .ToListAsync(cancellationToken);
        return changes
            .Where(e => e.Proposed is not null)
            .ToDictionary(e => e.Id, e => e.Proposed!.StartsAt < e.StartsAt ? e.Proposed.StartsAt : e.StartsAt);
    }

    public async Task MarkMaybeAsync(ApprovalTarget target, MaybeAnswer answer, CancellationToken cancellationToken)
    {
        var calendarEvent = await db.Events.SingleAsync(e => e.Id == target.TargetId, cancellationToken);
        calendarEvent.MarkMaybe(answer.Reason, answer.Deadline);
        await db.SaveChangesAsync(cancellationToken);
    }

    public Task NotifyAsync(ApprovalTarget target, MaybeNotice notice, IReadOnlyCollection<Guid> recipientMembershipIds, CancellationToken cancellationToken) =>
        MaybeNotices.AddAsync(db, clock, target, notice, recipientMembershipIds, cancellationToken);
}

/// <summary>The in-app notices a Maybe answer brings (#757), one per recipient.</summary>
internal static class MaybeNotices
{
    public static async Task AddAsync(
        CalendarDbContext db,
        TimeProvider clock,
        ApprovalTarget target,
        MaybeNotice notice,
        IReadOnlyCollection<Guid> recipientMembershipIds,
        CancellationToken cancellationToken)
    {
        var kind = notice switch
        {
            MaybeNotice.Maybe => CalendarNoticeKind.Maybe,
            MaybeNotice.Reminder => CalendarNoticeKind.MaybeReminder,
            MaybeNotice.Accepted => CalendarNoticeKind.MaybeAccepted,
            MaybeNotice.Declined => CalendarNoticeKind.MaybeDeclined,
            _ => CalendarNoticeKind.MaybeExpired,
        };
        var now = clock.GetUtcNow();
        db.Notifications.AddRange(recipientMembershipIds.Distinct().Select(id => new CalendarNotice
        {
            FamilyId = target.FamilyId,
            RecipientMembershipId = id,
            EventId = target.TargetId,
            Kind = kind,
            CreatedAt = now,
        }));
        await db.SaveChangesAsync(cancellationToken);
    }
}

/// <summary>Cancels a confirmed event once approved; declining keeps it.</summary>
internal sealed class CalendarCancelHandler(CalendarDbContext db) : IApprovalTargetHandler
{
    public string Type => ChangeRequestTypes.CalendarCancel;

    public int MinimumApprovals => 1;

    public async Task ApplyAsync(ApprovalTarget target, CancellationToken cancellationToken)
    {
        var calendarEvent = await db.Events.SingleAsync(e => e.Id == target.TargetId, cancellationToken);
        calendarEvent.Status = EventStatus.Cancelled;
        calendarEvent.ClearPendingChange();
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task RejectAsync(ApprovalTarget target, CancellationToken cancellationToken)
    {
        var calendarEvent = await db.Events.SingleAsync(e => e.Id == target.TargetId, cancellationToken);
        calendarEvent.ClearPendingChange();
        await db.SaveChangesAsync(cancellationToken);
    }
}
