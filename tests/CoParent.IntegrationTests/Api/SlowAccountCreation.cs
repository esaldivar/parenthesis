namespace CoParent.IntegrationTests.Api;

/// <summary>
/// Holds every new account row for a moment before it's inserted, until disposed, so two concurrent sign-ups both pass
/// Identity's own duplicate checks and the database's unique constraint decides which one wins (#878, Copilot review on
/// #884). Tests in the API collection run one at a time, so no other test sees the delay.
/// </summary>
public sealed class SlowAccountCreation : IAsyncDisposable
{
    private readonly ApiFactory _api;

    private SlowAccountCreation(ApiFactory api) => _api = api;

    public static async Task<SlowAccountCreation> StartAsync(ApiFactory api)
    {
        await api.QueryScalarAsync<object>("""
            CREATE OR REPLACE FUNCTION identity.test_slow_account_creation() RETURNS trigger LANGUAGE plpgsql AS
            $$ BEGIN PERFORM pg_sleep(1); RETURN NEW; END $$;
            CREATE TRIGGER test_slow_account_creation BEFORE INSERT ON identity.users
            FOR EACH ROW EXECUTE FUNCTION identity.test_slow_account_creation();
            """);
        return new SlowAccountCreation(api);
    }

    public async ValueTask DisposeAsync() => await _api.QueryScalarAsync<object>("""
        DROP TRIGGER IF EXISTS test_slow_account_creation ON identity.users;
        DROP FUNCTION IF EXISTS identity.test_slow_account_creation();
        """);
}
