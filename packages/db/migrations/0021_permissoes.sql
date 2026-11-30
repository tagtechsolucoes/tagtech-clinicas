-- Permissões por colaborador, além do papel. Chaves ausentes valem o padrão do papel
-- (ver packages/domain/src/team.ts): recepção vê financeiro e estoque; profissional vê a
-- agenda inteira.
ALTER TABLE memberships ADD COLUMN permissions jsonb NOT NULL DEFAULT '{}'::jsonb
  CHECK (jsonb_typeof(permissions) = 'object');
GRANT UPDATE (permissions) ON memberships TO tagtech_app;

-- A sessão passa a trazer o vínculo e as permissões de cada clínica.
DROP FUNCTION auth_session(text);
CREATE FUNCTION auth_session(p_token_hash text)
RETURNS TABLE (
  user_id uuid, email text, name text,
  tenant_id uuid, tenant_name text, role member_role, unit_id uuid,
  membership_id uuid, permissions jsonb
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.id, u.email, u.name, m.tenant_id, t.name, m.role, m.unit_id, m.id, m.permissions
  FROM sessions s
  JOIN users u ON u.id = s.user_id
  LEFT JOIN memberships m ON m.user_id = u.id
  LEFT JOIN tenants t ON t.id = m.tenant_id
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
  ORDER BY m.created_at
$$;
REVOKE ALL ON FUNCTION auth_session(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_session(text) TO tagtech_app;

DROP FUNCTION auth_team();
CREATE FUNCTION auth_team()
RETURNS TABLE (
  membership_id uuid, user_id uuid, name text, email text,
  role member_role, unit_id uuid, created_at timestamptz, permissions jsonb
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT m.id, u.id, u.name, u.email, m.role, m.unit_id, m.created_at, m.permissions
  FROM memberships m
  JOIN users u ON u.id = m.user_id
  WHERE m.tenant_id = current_tenant_id()
  ORDER BY m.created_at
$$;
REVOKE ALL ON FUNCTION auth_team() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_team() TO tagtech_app;
