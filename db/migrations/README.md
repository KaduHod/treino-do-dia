# Migrations — Prumo

Estrutura criada e revisada na Fase 4A. A expansão `0001`/`0002` foi aplicada
em 06/12/2026 na Fase 4B, após backup pré-expansão verificado; o checkpoint
gerou backup pós-expansão também verificado. **Transição e contração não foram
executadas.** Qualquer nova execução exige backup, revisão e autorização
explícita.

## Fases

| Pasta | Prefixo | Pode rodar automaticamente? | Conteúdo |
| --- | --- | --- | --- |
| `expansion/` | `0xxx` | Sim, somente com `up` explícito | Tabelas novas e colunas aditivas; preserva o código atual |
| `transition/` | `1xxx` | **Não** | Backfill e ativação gradual, após adaptação dos serviços |
| `contraction/` | `2xxx` | **Não** | Remove as colunas agregadas legadas e consolida o schema definitivo |

O runner executa **uma fase por invocação**. O comando padrão (`up`) roda
somente `expansion`; `transition` e `contraction` precisam ser solicitadas pelo
nome e dependem das fases anteriores registradas em `schema_migrations`.

## Ordem dos arquivos

O nome deve seguir `NNNN_nome_em_snake_case.sql`. A ordenação é determinística
pelo prefixo numérico. Os prefixos são únicos globalmente:

| Arquivo | Fase | Depende de |
| --- | --- | --- |
| `expansion/0001_expand_session_core.sql` | expansão | schema atual |
| `expansion/0002_expand_user_features.sql` | expansão | `users` |
| `transition/1001_transition_backfill_positions.sql` | transição | `0001`, `0002` |
| `transition/1002_transition_seed_preferences.sql` | transição | `0002` |
| `transition/1003_transition_identity_constraints.sql` | transição | `1001`, `1002` |
| `contraction/2001_contract_remove_entry_aggregates.sql` | contração | `1003` |

## Comandos (não executar sem autorização)

```bash
npm run db:migrate:list          # lê arquivos; não conecta ao banco
npm run db:migrate:selftest      # valida ordenação/checksum; não conecta
npm run db:migrate:status        # leitura do schema_migrations
npm run db:migrate:dry-run       # lista pendências da expansão sem escrever
npm run db:migrate               # aplica SOMENTE expansão
npm run db:migrate:transition -- --confirm-transition    # 5A, escritores parados
npm run db:migrate:contraction -- --confirm-contraction  # 5C, após validação
```

Após uma instalação limpa por `db/init/01-schema.sql`, o schema já representa
o estado final. Use `npm run db:migrate:baseline -- --confirm-clean-install`
somente depois de validar que a instalação está íntegra; isso registra as
migrations como aplicadas sem executá-las. O baseline confere colunas, tipos,
nullability, defaults, `active_user_id` VIRTUAL, índices, CHECKs e FKs
essenciais, e rejeita colunas/índices/CHECKs legados.

## Backfill e pré-validações

- `1001` preserva posições positivas existentes e preenche apenas NULL com
  `MAX(position) + ordem de id`. Antes de alterar linhas, aborta se houver
  posição zero, posição duplicada na sessão ou estouro de `SMALLINT UNSIGNED`.
- `1003` aborta se houver posição NULL/zero, posição duplicada ou sequência de
  sessão duplicada.
- A falha de pré-validação aparece como erro 1062 em uma tabela temporária de
  marcador. Não é uma tentativa de corrigir dados: inspecione as consultas da
  seção 7.3 de `references/DATABASE.md` antes de prosseguir.
- Nenhuma migration converte `reps`/`weight_kg`/`done` em séries realizadas.

## Segurança

- O runner verifica MySQL 8.4+ (rejeita MariaDB), o schema conectado, a timezone
  UTC da sessão e as tabelas obrigatórias antes de escrever.
- DDL no MySQL faz commit implícito. Uma migration pode ficar parcialmente
  aplicada mesmo sem registro em `schema_migrations`.
- O runner possui marcadores de aplicação parcial e bloqueia a reexecução
  automática. Ele não tenta reparar nem apagar objetos.
- O runner para no primeiro erro e só registra sucesso após o arquivo inteiro.
- Falha parcial exige inspeção em `information_schema` e correção manual ou
  restauração do backup. Não existe rollback automático de DDL.
- `GET_LOCK` impede runners concorrentes, mas **não** interrompe escritores da
  aplicação. `transition` e `contraction` exigem janela coordenada com a
  aplicação antiga parada.
- Nunca execute `transition` ou `contraction` junto com o deploy do código
  antigo. Ver `references/DATABASE.md`.
