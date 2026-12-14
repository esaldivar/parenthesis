namespace CoParent.IntegrationTests.Api;

/// <summary>
/// Makes saving a Terms of Service acceptance fail in the database until disposed (#878), so tests can prove sign-up
/// keeps no account without one. Tests in the API collection run one at a time, so no other test sees the failure.
/// </summary>
public sealed class TermsAcceptanceFailure : IAsyncDisposable
{
    private readonly ApiFactory _api;

    private TermsAcceptanceFailure(ApiFactory api) => _api = api;

    public static async Task<TermsAcceptanceFailure> StartAsync(ApiFactory api)
    {
        await api.QueryScalarAsync<object>("""
            CREATE OR REPLACE FUNCTION identity.test_fail_terms_acceptance() RETURNS trigger LANGUAGE plpgsql AS
            $$ BEGIN RAISE EXCEPTION 'test: terms acceptance storage unavailable'; END $$;
            CREATE TRIGGER test_fail_terms_acceptance BEFORE INSERT ON identity.terms_acceptances
            FOR EACH ROW EXECUTE FUNCTION identity.test_fail_terms_acceptance();
            """);
        return new TermsAcceptanceFailure(api);
    }

    public async ValueTask DisposeAsync() => await _api.QueryScalarAsync<object>("""
        DROP TRIGGER IF EXISTS test_fail_terms_acceptance ON identity.terms_acceptances;
        DROP FUNCTION IF EXISTS identity.test_fail_terms_acceptance();
        """);
}
