using System.Net;
using System.Net.Mail;
using CoParent.Infrastructure.Email;

namespace CoParent.Api.Hosting;

internal static class SupportEndpoints
{
    private const string Recipient = "support@parenthesisfamily.com";
    internal const string RateLimitPolicy = "support";

    // Signed-out users need support for account recovery. The API group still validates antiforgery tokens,
    // and the support rate limiter partitions signed-in callers by user and signed-out callers by client address.
    public static void MapSupportEndpoints(this IEndpointRouteBuilder api) =>
        api.MapPost("/support", SendAsync)
            .AllowAnonymous()
            .RequireRateLimiting(RateLimitPolicy);

    private static async Task<IResult> SendAsync(
        SupportSubmission submission, IEmailSender sender, CancellationToken cancellationToken)
    {
        var replyEmail = submission.ReplyEmail?.Trim();
        var message = submission.Message?.Trim();
        if (string.IsNullOrEmpty(replyEmail) || replyEmail.Length > 254
            || !MailAddress.TryCreate(replyEmail, out var address) || address.Address != replyEmail
            || string.IsNullOrEmpty(message) || message.Length > 4000)
        {
            return Results.BadRequest();
        }

        var text = $"Reply email: {replyEmail}\n\n{message}";
        var html = $"<pre style=\"white-space:pre-wrap\">{WebUtility.HtmlEncode(text)}</pre>";
        // Reply-To is the requester, so replying from the support inbox reaches them rather than the no-reply sender.
        await sender.SendAsync(
            new EmailMessage(Recipient, "Parenthesis support request", text, html, ReplyTo: address.Address), cancellationToken);
        return Results.NoContent();
    }

    internal sealed record SupportSubmission(string? ReplyEmail, string? Message);
}
