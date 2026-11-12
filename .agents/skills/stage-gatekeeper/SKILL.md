---
name: stage-gatekeeper
description: >-
  Use this skill at the start and end of every task or when the user asks to start a new feature
  or skip ahead in the roadmap. Enforces Stage-Gate verification, blocks skipping stages with
  clear technical/functional justifications, and updates project documentation after each iteration.
---

# TabGis — Governança de Etapas (Stage-Gatekeeper)

Este skill coordena **`tiago-tester`**, **`ana-funcional`** e **`pedro-postgis`** para garantir que o projeto avance com solidez, **impedindo o pulo de etapas**.

## 1. Como Agir Quando o Usuário Pedir para Avançar ou Pular Etapas

1. Consultar [`docs/mds/ROADMAP_ETAPAS_GATEKEEPER.md`](../../../docs/mds/ROADMAP_ETAPAS_GATEKEEPER.md) e [`docs/mds/CONTEXT_STATE.md`](../../../docs/mds/CONTEXT_STATE.md).
2. Verificar se todos os **Critérios de Desbloqueio (Gate Checklist)** da etapa atual estão marcados como `✅ Concluído`.
3. **Se houver qualquer pendência na etapa atual e o usuário pedir algo de uma etapa posterior:**
   - **BLOQUEAR O PULO IMEDIATAMENTE** de forma clara, respeitosa e fundamentada.
   - Apresentar o **Parecer do Gatekeeper** contendo:
     - **Etapa Atual vs. Etapa Solicitada**;
     - **Pendências Exatas em Aberto** na etapa atual;
     - **Justificativa Técnica e Funcional do Bloqueio** (explicando como pular a base comprometeria os diagramas unifilares, o cálculo de OMS ou a integridade do banco);
     - **Ação Imediata Proposta** para resolver as pendências da etapa atual.

## 2. Ritual Obrigatório de Fechamento de Iteração

Ao concluir qualquer entrega ou sub-etapa:
1. **Testes (`tiago-tester`):** Garantir que a lógica pura em `backend/lib/` possui testes unitários (`*.test.js`) e que não há regressões.
2. **Traduções (`ana-funcional`):** Se houver novas chaves de interface, atualizar `infra/sql/02_populate_translations.sql` (ou script de módulo correspondente) nos 4 idiomas (`EN`, `PT`, `ES`, `IT`).
3. **Documentação Viva:** Atualizar **obrigatoriamente**:
   - [`docs/mds/CONTEXT_STATE.md`](../../../docs/mds/CONTEXT_STATE.md)
   - [`docs/mds/ROADMAP_ETAPAS_GATEKEEPER.md`](../../../docs/mds/ROADMAP_ETAPAS_GATEKEEPER.md)
   - Documentos específicos do módulo alterado em `docs/mds/`.

