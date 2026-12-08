-- NeoLend Financial Corp. - Database-per-Service Isolation Script
-- Each microservice gets its own database and dedicated role.
-- PUBLIC access is revoked on all databases so no service can connect to another's DB.
-- svc_auditoria is strictly restricted to SELECT + INSERT (append-only regulatory store).

-- 1. Create dedicated service roles
CREATE ROLE svc_solicitudes LOGIN PASSWORD 'solicitudes_pass';
CREATE ROLE svc_scoring LOGIN PASSWORD 'scoring_pass';
CREATE ROLE svc_creditos LOGIN PASSWORD 'creditos_pass';
CREATE ROLE svc_desembolsos LOGIN PASSWORD 'desembolsos_pass';
CREATE ROLE svc_cobranza LOGIN PASSWORD 'cobranza_pass';
CREATE ROLE svc_inversionistas LOGIN PASSWORD 'inversionistas_pass';
CREATE ROLE svc_fraude LOGIN PASSWORD 'fraude_pass';
CREATE ROLE svc_educacion LOGIN PASSWORD 'educacion_pass';
CREATE ROLE auditoria_migrator LOGIN PASSWORD 'auditoria_migrator_pass';
CREATE ROLE svc_auditoria LOGIN PASSWORD 'auditoria_pass';

-- 2. Create databases with isolated ownership
CREATE DATABASE solicitudes OWNER svc_solicitudes;
CREATE DATABASE scoring OWNER svc_scoring;
CREATE DATABASE creditos OWNER svc_creditos;
CREATE DATABASE desembolsos OWNER svc_desembolsos;
CREATE DATABASE cobranza OWNER svc_cobranza;
CREATE DATABASE inversionistas OWNER svc_inversionistas;
CREATE DATABASE fraude OWNER svc_fraude;
CREATE DATABASE educacion OWNER svc_educacion;
CREATE DATABASE auditoria OWNER auditoria_migrator;

-- 3. Revoke PUBLIC connect privileges across every service database
REVOKE ALL ON DATABASE solicitudes FROM PUBLIC;
REVOKE ALL ON DATABASE scoring FROM PUBLIC;
REVOKE ALL ON DATABASE creditos FROM PUBLIC;
REVOKE ALL ON DATABASE desembolsos FROM PUBLIC;
REVOKE ALL ON DATABASE cobranza FROM PUBLIC;
REVOKE ALL ON DATABASE inversionistas FROM PUBLIC;
REVOKE ALL ON DATABASE fraude FROM PUBLIC;
REVOKE ALL ON DATABASE educacion FROM PUBLIC;
REVOKE ALL ON DATABASE auditoria FROM PUBLIC;

-- 4. Grant explicit CONNECT only to each owning/authorized role
GRANT ALL PRIVILEGES ON DATABASE solicitudes TO svc_solicitudes;
GRANT ALL PRIVILEGES ON DATABASE scoring TO svc_scoring;
GRANT ALL PRIVILEGES ON DATABASE creditos TO svc_creditos;
GRANT ALL PRIVILEGES ON DATABASE desembolsos TO svc_desembolsos;
GRANT ALL PRIVILEGES ON DATABASE cobranza TO svc_cobranza;
GRANT ALL PRIVILEGES ON DATABASE inversionistas TO svc_inversionistas;
GRANT ALL PRIVILEGES ON DATABASE fraude TO svc_fraude;
GRANT ALL PRIVILEGES ON DATABASE educacion TO svc_educacion;
GRANT ALL PRIVILEGES ON DATABASE auditoria TO auditoria_migrator;
GRANT CONNECT ON DATABASE auditoria TO svc_auditoria;

-- 5. Enforce append-only (SELECT + INSERT only) for svc_auditoria
\connect auditoria
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO auditoria_migrator;
GRANT USAGE ON SCHEMA public TO svc_auditoria;

ALTER DEFAULT PRIVILEGES FOR ROLE auditoria_migrator IN SCHEMA public
  GRANT SELECT, INSERT ON TABLES TO svc_auditoria;
ALTER DEFAULT PRIVILEGES FOR ROLE auditoria_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO svc_auditoria;

-- 6. Enable uuid-ossp extension in all remaining databases
\connect solicitudes
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
\connect scoring
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
\connect creditos
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
\connect desembolsos
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
\connect cobranza
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
\connect inversionistas
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
\connect fraude
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
\connect educacion
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
