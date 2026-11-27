# TabGis — Guia de Arranque (Getting Started)

Este guia leva do clone do GitHub até a POC a correr no browser — **do notebook ou de outra máquina na LAN**.

---

## 1. Pré-requisitos

- Docker + Docker Compose v2  
- Portas livres no **servidor** onde corre a stack: `8088` (UI), `8080` (GeoServer), `8081` (tiles), `5433` (PostGIS)  
- Git  
- Browser moderno (Chrome / Edge / Firefox)

> **Importante (notebook ≠ servidor):** se o Docker corre no `homeserver` (`192.168.0.100`), abra no notebook:
>
> ```text
> http://192.168.0.100:8088/
> ```
>
> `http://127.0.0.1:8088/` no notebook **não** aponta para o TabGis do servidor.

---

## 2. Clonar e subir

```bash
git clone https://github.com/wesleyspo/TabGis.git
cd TabGis
docker compose -f infra/docker-compose.yml up -d
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

Contentores esperados: `infra-web-1`, `infra-api-1`, `infra-db-1`, `infra-geoserver-1`, `infra-tileserver-1`.

Descobrir o IP do servidor:

```bash
hostname -I | awk '{print $1}'
# exemplo: 192.168.0.100
```

---

## 3. Abrir a UI

| Onde está o browser | URL |
| :--- | :--- |
| No mesmo host do Docker | `http://127.0.0.1:8088/` **ou** `http://192.168.0.100:8088/` |
| Num notebook na LAN | **`http://192.168.0.100:8088/`** (IP/hostname do servidor) |

Deve ver o mapa Leaflet e a topbar **TabGis · Início · Operação**.

![Início](../assets/portfolio/01-inicio-mapa.png)

---

## 4. Tour de 5 minutos

1. **Operação** — abre o Centro de Controlo (split painel + mapa).  
2. Guia **OMS** — grelha de ordens; filtros Org / Base / Estado / Tipo (multi-selecção); subnav **Ordens | Chamadas**.  
3. Clique **Mapa** numa linha — o mapa centra no activo (marcador ▲).  
4. Guia **ESQ** — escolha uma vista (ex. `AL-Norte-Dense`); modos Unifilar / Galhos / Trilha.  
5. Guia **MWM** — equipas e rotas 48 h.  
6. **Camadas** (topbar) — satélite, rede técnica, calor OMS, domínio multi-utility.

Detalhe visual: [`PORTFOLIO_SHOWCASE.md`](./PORTFOLIO_SHOWCASE.md).

---

## 5. Migrações SQL (primeira instalação)

A ordem canónica está em [`CONTEXT_STATE.md`](./CONTEXT_STATE.md) (tabela *Scripts versionados*) e em [`DEPLOY.md`](./DEPLOY.md).

Exemplo (após o DB estar saudável):

```bash
# Credenciais padrão do compose: tabgis_admin / tabgis_db na porta host 5433
export PGPASSWORD='…'   # ver infra/docker-compose.yml
for f in infra/sql/0*.sql infra/sql/1*.sql infra/sql/2*.sql infra/sql/3*.sql infra/sql/4*.sql infra/sql/5*.sql; do
  [ -f "$f" ] || continue
  echo ">>> $f"
  psql -h 127.0.0.1 -p 5433 -U tabgis_admin -d tabgis_db -f "$f"
done
```

Scripts são **idempotentes** (`IF NOT EXISTS` / `ON CONFLICT`).

---

## 6. Sessão / privilégios (POC)

A POC usa **sessão simulada** (sem login real):

1. Engrenagem → **Gerenciar utilizadores**  
2. Escolher utilizador com privilégios `module.oms` / `module.mwm` / `module.esq`  
3. Recarregar guias Operação  

---

## 7. Desenvolvimento local

| Peça | Nota |
| :--- | :--- |
| Frontend | Montado em `infra-web-1` → editar `frontend/` reflecte em `:8088` |
| API | Preferir `node --watch` (compose); se o contentor ainda for `npm start`, peça *recreate da API* |
| Testes unitários | `docker exec infra-api-1 npm test` |
| E2E | `cd e2e && npx playwright test` (UI em `:8088`) |

---

## 8. Problemas frequentes

| Sintoma | Causa provável | Acção |
| :--- | :--- | :--- |
| Notebook: página não abre | A usar `localhost` do portátil | Usar IP do servidor (`192.168.0.100`) |
| `git push` / DNS falha | Sem rota default no servidor | `sudo ip route add default via <gateway>` |
| Mapa cinzento | Tiles / GeoServer a aquecer | Esperar; Camadas → satélite offline; ver TileServer `:8081` |
| OMS vazio | Sem privilégio / sessão | Seleccionar utilizador na config |
| `/api/oms/calls` 404 | Processo Node antigo | Autorizar recreate da API com `--watch` |

---

## 9. Próximos documentos

- Deploy detalhado: [`DEPLOY.md`](./DEPLOY.md)  
- Estado vivo: [`CONTEXT_STATE.md`](./CONTEXT_STATE.md)  
- Portfólio com prints: [`PORTFOLIO_SHOWCASE.md`](./PORTFOLIO_SHOWCASE.md)  
- Índice geral: [`../README.md`](../README.md)
