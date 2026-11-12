---
name: shared-env-postgis-safety
description: >-
  Use this skill before running any database migration, SQL query, GeoServer publication,
  or Docker container operation in TabGis. Enforces the Shared-Environment Safety Protocol
  (coexistence with another AI) and PostgreSQL/PostGIS idempotency rules.
---

# TabGis — Protocolo de Segurança em Ambiente Compartilhado & PostGIS

Este skill orienta **`ines-infra`** e **`pedro-postgis`** na operação segura do servidor `homeserver` compartilhado com outra IA.

## 1. Regras Absolutas de Ambiente Compartilhado

1. **Zero Restart sem Permissão Explícita e Validação:**
   - É **TERMINANTEMENTE PROIBIDO** reiniciar o servidor host, o banco `infra-db-1`, a API `infra-api-1`, o `infra-geoserver-1`, o `infra-tileserver-1` ou o `infra-web-1` sem:
     1. Validar se há uso ativo;
     2. Pedir permissão explícita ao usuário e aguardar confirmação.
2. **Checklist de Validação de Uso Ativo (Read-Only):**
   - Verificar conexões ativas no PostgreSQL:
     `SELECT pid, usename, application_name, state, query_start, left(query, 80) FROM pg_stat_activity WHERE datname = 'tabgis_db' AND state <> 'idle';`
   - Verificar estado do Git (`git status -sb`) para nunca sobrescrever nem reverter alterações não commitadas feitas pela outra IA na mesma árvore de trabalho.
   - Usar sempre `infra/docker-compose.yml` (nunca o `docker-compose.yml` experimental da raiz).

## 2. Diretrizes PostgreSQL / PostGIS (`pedro-postgis`)

1. **Idempotência Total em `infra/sql/`:**
   - Usar `CREATE SCHEMA IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, `ON CONFLICT (...) DO UPDATE/NOTHING`.
   - Numeração sequencial preservada (`01_` até `28_`, próximos scripts `29_`, `30_`...).
2. **Política de Auditoria Pré-Delete (`audit.operations_row_archive`):**
   - Nenhuma tabela operacional crítica (`operations.*`, `gis.network_span`, `oms.*`, `mwm.*`) pode sofrer `DELETE` sem trigger `BEFORE DELETE` que arquive o snapshot JSONB em `audit.operations_row_archive`.
3. **Política de Eventos (`events.event`):**
   - Alimentado exclusivamente via função `events.append_event` invocada pelo barramento Node (`backend/lib/events/`), **sem triggers PostgreSQL** em `events`.
4. **Topologia Nativa (`tabgis_utilities_topo`):**
   - Sempre validar a integridade com `SELECT * FROM topology.ValidateTopology('tabgis_utilities_topo');` e limpar primitivas órfãs via `gis.prune_orphan_topology_primitives(true/false)`.

