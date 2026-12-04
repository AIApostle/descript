GRANT USAGE ON SCHEMA nickel TO nickel_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA nickel TO nickel_runtime;
GRANT EXECUTE ON FUNCTION nickel.lookup_active_account(text) TO nickel_runtime;
