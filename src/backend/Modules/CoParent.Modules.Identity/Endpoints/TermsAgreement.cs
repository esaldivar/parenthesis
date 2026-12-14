using CoParent.Modules.Identity.Domain;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;

namespace CoParent.Modules.Identity.Endpoints;

/// <param name="Version">The Terms of Service version a new account agrees to.</param>
internal sealed record TermsVersionView(string Version);

/// <summary>
/// Responses for the server's check that a sign-up agreed to the current Terms of Service (#878). The page sends the
/// version shown beside the checkbox only when it's ticked; the server alone decides whether that is still current.
/// </summary>
internal static class TermsAgreement
{
    /// <summary>Set on the 409 when the terms changed during sign-up, so the page can ask the person to agree again.</summary>
    public const string ChangedReason = "terms-changed";

    public static TermsVersionView Current() => new(TermsOfService.CurrentVersion);

    public static ValidationProblem Missing() => TypedResults.ValidationProblem(new Dictionary<string, string[]>
    {
        ["terms"] = ["Agree to the Terms of Service to create an account."],
    });

    public static ProblemHttpResult Changed() => TypedResults.Problem(
        title: "The Terms of Service have changed.",
        detail: "Review the updated Terms of Service and agree to them to create your account.",
        statusCode: StatusCodes.Status409Conflict,
        extensions: new Dictionary<string, object?> { ["reason"] = ChangedReason, ["termsVersion"] = TermsOfService.CurrentVersion });

    public static ProblemHttpResult NotSaved() => TypedResults.Problem(
        title: "Your account wasn't created.",
        detail: "Parenthesis couldn't save your agreement to the Terms of Service. Nothing was kept; try again.",
        statusCode: StatusCodes.Status503ServiceUnavailable);
}
