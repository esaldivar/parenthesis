using System.Net;
using System.Net.Mail;
using CoParent.Infrastructure.Email;

namespace CoParent.Api.Hosting;

internal static class SupportEndpoints
{
    private const string Recipient = "support@parenthesisfamily.com";

    // Signed-out users need support for account recovery. The API group still validates antiforgery tokens,
    // and the existing email rate limiter shares one budget across anonymous requests.
    public static void MapSupportEndpoints(this IEndpointRouteBuilder api) =>
        api.MapPost("/support", SendAsync)
            .AllowAnonymous()
            .RequireRateLimiting(FeedbackEndpoints.RateLimitPolicy);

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
        await sender.SendAsync(new EmailMessage(Recipient, "Parenthesis support request", text, html), cancellationToken);
        return Results.NoContent();
    }

    internal sealed record SupportSubmission(string? ReplyEmail, string? Message);
}
