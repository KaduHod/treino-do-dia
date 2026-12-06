# PRUMO — DIRETRIZES TÉCNICAS E PLANO DE MIGRAÇÃO

## 1. Papel e objetivo

Atue como engenheiro de software sênior, especializado em arquitetura web, desenvolvimento full-stack, integração de APIs e implementação de interfaces UI/UX de alta fidelidade.

Estamos iniciando o processo de redesign e evolução de uma aplicação de musculação chamada **Prumo**.

O projeto possui uma versão funcional existente e um novo protótipo visual desenvolvido separadamente, que passou por 46 versões de refinamento de interface e experiência do usuário.

O objetivo é migrar a aplicação existente para o novo design, reproduzindo com a máxima fidelidade possível o protótipo V46, preservando a arquitetura tecnológica original, as integrações existentes e as regras de negócio já implementadas.

Não reconstrua o projeto do zero. Trabalhe sobre a estrutura existente, reutilizando tudo o que for tecnicamente adequado.

---

## 2. Stack tecnológica obrigatória

A stack atual deve ser preservada integralmente:

- **HTMX:** interações dinâmicas, requisições e atualizações parciais do HTML.
- **Tailwind CSS:** estilização, responsividade e implementação do design system.
- **Node.js:** backend, rotas, serviços e regras de negócio.
- **MySQL:** persistência dos dados internos da aplicação.
- **API em Go:** fornecimento de exercícios e estruturas relacionadas.
- **JavaScript nativo:** comportamentos específicos do navegador, cronômetros, gráficos e microinterações, quando necessário.
- **Docker:** infraestrutura existente, que deverá permanecer intocada durante o desenvolvimento.

### Restrições

- Não substitua nenhuma das tecnologias principais.
- Não introduza React, Vue, Next.js, Angular, Svelte ou frameworks frontend equivalentes.
- Não substitua o backend existente.
- Não altere a arquitetura sem necessidade comprovada e autorização.
- Não instale novas dependências sem autorização.
- Não atualize versões de dependências indiscriminadamente.
- Preserve o sistema de templates existente, caso haja um.

O protótipo HTML não deve ser utilizado como justificativa para substituir a arquitetura atual.

---

## 3. Contexto do projeto existente

A aplicação atual utiliza uma API desenvolvida em Go para consultar exercícios e estruturas relacionadas aos exercícios.

Também possui um banco de dados próprio em MySQL para gerenciamento dos dados internos da aplicação.

A versão atual é funcionalmente mais simples do que o novo protótipo.

Algumas funcionalidades apresentadas na V46 ainda não foram implementadas no sistema original.

O gerenciamento de usuários, por exemplo, ainda não está completamente implementado, embora exista uma tabela de usuários no banco de dados.

Portanto:

- Não presuma que autenticação, sessões, usuários ou permissões já estejam implementados.
- Não presuma a existência de endpoints ou funcionalidades sem verificar o código.
- Identifique quais funcionalidades existem efetivamente.
- Diferencie funcionalidades existentes de funcionalidades simuladas no protótipo.
- Preserve as funcionalidades atuais.
- Identifique oportunidades de reutilização de serviços, rotas e componentes.
- Não implemente todas as funcionalidades ausentes de maneira indiscriminada.

A migração deverá contemplar duas frentes distintas:

1. Redesign das funcionalidades existentes.
2. Implementação progressiva das funcionalidades ausentes.

---

## 4. Materiais de referência

Os materiais desenvolvidos durante o processo de UI/UX estão disponíveis na pasta `references/`, localizada na raiz do projeto.

Estrutura esperada:

```text
references/
├── Prumo-prototipo-v46.html
├── Prumo_Estudo_UI_UX_V46.pdf
├── LEIA-ME.txt
├── assets/
└── fonts/
```

### Protótipo HTML V46

O arquivo `Prumo-prototipo-v46.html` é a principal referência visual da aplicação.

Analise integralmente:

- Estrutura HTML.
- Estilos CSS.
- Layouts.
- Componentes.
- Tipografia.
- Cores.
- Espaçamentos.
- Bordas.
- Sombras.
- Transparências.
- Fotografias.
- Iconografia.
- Responsividade.
- Modos claro e escuro.
- Estados de interação.
- Animações.
- Microinterações.
- Comportamentos JavaScript.
- Fluxos de navegação.

Não utilize o protótipo apenas como inspiração.

A implementação deverá reproduzir sua identidade visual, composição, hierarquia, proporções e comportamento com a máxima fidelidade possível.

### Documentação UI/UX

O arquivo `Prumo_Estudo_UI_UX_V46.pdf` contém a consolidação do estudo de produto e experiência do usuário.

Utilize-o para compreender:

- Estratégia de produto.
- Arquitetura da informação.
- Sitemap.
- User flows.
- Jornadas de utilização.
- Design system.
- Responsividade.
- Organização das funcionalidades.
- Decisões de interface.
- Critérios de validação.

### Assets e fontes

Utilize os recursos disponibilizados nas pastas `assets/` e `fonts/`.

Não substitua imagens, fontes ou ícones arbitrariamente.

Caso algum recurso esteja ausente, identifique a pendência e informe o responsável.

Não considere uma fonte substituta como solução visual definitiva.

A pasta `references/` deve permanecer como referência durante toda a migração. Não modifique seus arquivos originais.

---

## 5. Documentação e integração com a API Go

A documentação pública da API está disponível em:

https://gymapi.kadu.tec.br/

Utilize essa documentação como referência complementar para compreender:

- Endpoints.
- Métodos HTTP.
- Parâmetros.
- Estruturas de resposta.
- Informações sobre exercícios.
- Recursos disponibilizados pela API.

### Atenção: documentação desatualizada

A documentação pública não representa integralmente a versão atual da API.

As funcionalidades adicionais da API que ainda não estão documentadas já possuem implementação no projeto atual que estamos migrando.

Consequentemente:

- Analise o código existente antes de concluir que determinada funcionalidade não está disponível.
- Identifique todos os endpoints atualmente utilizados.
- Analise os serviços responsáveis pela comunicação com a API.
- Identifique parâmetros, estruturas de resposta e tratamentos de erros.
- Preserve as integrações existentes, inclusive aquelas não documentadas publicamente.
- Não remova funcionalidades por ausência de documentação.
- Não implemente novamente funcionalidades que já existem.
- Não substitua a API Go por uma implementação em Node.js.
- Não duplique o catálogo de exercícios no banco MySQL.
- Não invente endpoints ou estruturas de resposta.
- Não modifique os contratos existentes da API.
- Não altere o código da API Go.

### Ambiente local da API

Existe uma instância da API Go executando localmente em modo de desenvolvimento.

Seu endereço e porta estão configurados no código existente.

Identifique essas configurações diretamente no projeto.

Durante o desenvolvimento, priorize a utilização da API local já disponível.

Não substitua a URL configurada pela URL da documentação pública.

Não altere variáveis de ambiente ou configurações de conexão sem necessidade comprovada e autorização.

---

## 6. Hierarquia das fontes de verdade

Em caso de divergências entre os materiais, utilize as seguintes prioridades.

### Referência técnica

1. Código-fonte do projeto atual.
2. Contratos e respostas reais da API Go em ambiente de desenvolvimento.
3. Schema e estruturas existentes do MySQL.
4. Documentação pública da API.

### Referência visual e de experiência

1. Protótipo HTML V46.
2. Documentação de UI/UX da Prumo.
3. Assets e fontes disponibilizados.

O projeto original é a fonte de verdade da arquitetura técnica.

O protótipo V46 é a fonte de verdade da interface desejada.

O objetivo é unir essas duas referências sem comprometer nenhuma delas.

Caso exista incompatibilidade entre o protótipo e a arquitetura atual, documente a diferença e proponha uma solução antes de realizar alterações estruturais.

---

## 7. Diretrizes de implementação visual

A nova interface deve preservar a identidade visual desenvolvida para a Prumo.

### Design system

Extraia os valores reais do protótipo e organize-os em uma estrutura reutilizável compatível com a versão do Tailwind CSS existente no projeto.

Identifique:

- Cores primárias.
- Cores secundárias.
- Cores semânticas.
- Cores de superfície.
- Cores de texto.
- Bordas.
- Tipografia.
- Pesos tipográficos.
- Tamanhos de fonte.
- Espaçamentos.
- Raios de arredondamento.
- Sombras.
- Opacidades.
- Transições.
- Breakpoints.
- Tokens dos modos claro e escuro.

Centralize esses valores sempre que tecnicamente adequado.

Evite duplicação desnecessária de estilos e valores arbitrários espalhados pela aplicação.

### Componentização

Identifique e reutilize componentes recorrentes, como:

- Botões.
- Inputs.
- Selects.
- Cards.
- Indicadores.
- Badges.
- Calendários.
- Navegação.
- Modais.
- Bottom sheets.
- Filtros.
- Gráficos.
- Listas de exercícios.
- Cronômetros.
- Indicadores de progresso.
- Estados vazios.
- Estados de carregamento.
- Mensagens de erro.

A componentização deverá respeitar a arquitetura de templates existente.

### Fidelidade visual

Não simplifique a interface com justificativas genéricas.

Não substitua componentes personalizados por componentes genéricos que descaracterizem o design.

Não utilize estilos padrão de bibliotecas como solução definitiva.

Preserve:

- Hierarquia visual.
- Alinhamentos.
- Composição.
- Proporções.
- Tipografia.
- Espaçamentos.
- Comportamento responsivo.
- Identidade visual.
- Qualidade das interações.

Quando houver dúvidas sobre a aparência de um componente, consulte o protótipo V46.

### Responsividade

A aplicação deverá contemplar:

- Mobile.
- Tablet.
- Desktop.

As versões mobile e desktop possuem decisões de interface específicas.

Não trate o desktop como uma simples ampliação da versão mobile.

Não trate o mobile como uma versão comprimida do desktop.

A versão mobile aprovada no protótipo deverá ser preservada visualmente, sem alterações arbitrárias.

### Temas

Implemente os modos claro e escuro conforme o protótipo.

Garanta:

- Contraste adequado.
- Consistência entre componentes.
- Legibilidade.
- Estados interativos.
- Persistência da preferência de aparência, utilizando uma solução adequada à arquitetura existente.

---

## 8. Diretrizes de integração com HTMX e Node.js

A aplicação deve continuar utilizando HTMX como tecnologia principal de interações dinâmicas baseadas em requisições HTTP.

Priorize:

- Renderização HTML pelo servidor.
- Reutilização de templates e fragmentos.
- Atualizações parciais de componentes.
- Reutilização das rotas existentes.
- Tratamento consistente de erros.
- Estados de carregamento.
- Redução de JavaScript desnecessário.

Utilize JavaScript nativo quando o comportamento exigir execução local no navegador, como:

- Cronômetros de treino.
- Cronômetros de descanso.
- Animações.
- Gráficos.
- Microinterações.
- Controles interativos específicos.

Não copie indiscriminadamente o JavaScript presente no protótipo.

O protótipo foi desenvolvido para simular uma aplicação funcional, inclusive utilizando dados demonstrativos e armazenamento local.

Na aplicação real:

- Utilize a API Go para os dados de exercícios.
- Utilize o backend Node.js para as regras de negócio.
- Utilize o MySQL para persistência de informações internas.
- Não utilize localStorage como banco de dados principal.
- Não mantenha dados fictícios como solução definitiva.
- Não simule funcionalidades que já possuem implementação real.

Preserve o funcionamento dos scripts após atualizações parciais realizadas pelo HTMX.

Evite duplicação de event listeners, inicializações repetidas de componentes e perda de estado durante a navegação.

---

## 9. Ambiente de desenvolvimento e Docker

O projeto utiliza Docker, porém a infraestrutura de containers não faz parte do escopo atual da migração.

Durante todo o processo, trabalhe exclusivamente no ambiente de desenvolvimento local.

Não se preocupe em reconstruir imagens Docker a cada alteração.

A atualização da imagem do aplicativo será realizada somente ao final do projeto, após a conclusão e aprovação das funcionalidades.

### Restrições obrigatórias

- Não modifique o Dockerfile.
- Não modifique arquivos Docker Compose.
- Não construa novas imagens Docker.
- Não altere containers existentes.
- Não reinicie containers sem autorização.
- Não remova containers.
- Não remova imagens.
- Não remova volumes.
- Não altere configurações de infraestrutura.
- Não altere configurações de produção.
- Não realize deploy.
- Não execute procedimentos de publicação.
- Não altere pipelines de CI/CD.

Utilize os serviços locais existentes e os comandos de desenvolvimento disponíveis no projeto.

Identifique esses comandos durante a auditoria.

Caso algum serviço esteja indisponível ou exista algum impedimento relacionado à infraestrutura, informe o responsável.

Não tente resolver o problema alterando Docker ou serviços externos por conta própria.

Caso identifique uma necessidade futura de alteração na infraestrutura, documente-a para a etapa final.

---

## 10. Controle de versão — Git

Todo o desenvolvimento deverá ocorrer exclusivamente na branch:

`redesign/prumo-v46`

Caso o responsável tenha definido outro nome para a branch de redesign, utilize somente a branch explicitamente autorizada.

Antes de iniciar qualquer alteração, verifique:

```bash
git branch --show-current
git status
```

Não descarte alterações existentes no working tree.

Se a branch atual não corresponder à branch autorizada, interrompa as alterações e informe o responsável.

### Operações proibidas

- Realizar merge.
- Realizar rebase.
- Alterar outras branches.
- Alternar para outras branches sem autorização.
- Realizar push para o repositório remoto.
- Criar pull requests.
- Realizar force push.
- Excluir branches.
- Executar reset destrutivo.
- Executar git clean destrutivo.
- Descartar alterações existentes.
- Sobrescrever trabalho não relacionado à migração.
- Criar commits sem autorização.

A integração com a branch principal será realizada exclusivamente pelo responsável do projeto, após a aprovação final.

Em nenhuma circunstância considere a conclusão de uma etapa como autorização automática para realizar merge, push ou deploy.

---

## 11. Segurança e integridade dos dados

Preserve as informações e credenciais existentes no projeto.

Não exponha:

- Chaves de API.
- Tokens.
- Senhas.
- Credenciais do banco de dados.
- Segredos de autenticação.
- Conteúdo sensível de arquivos de ambiente.
- Dados pessoais de usuários.

Não inclua essas informações nos relatórios.

Não adicione credenciais diretamente ao código-fonte.

Não execute comandos destrutivos no banco de dados.

Não execute migrations sem autorização.

Não modifique schemas, tabelas, relacionamentos ou dados existentes sem aprovação explícita.

Caso seja necessária uma evolução do banco de dados, apresente previamente:

- Justificativa.
- Estrutura proposta.
- Impacto nas funcionalidades.
- Compatibilidade com dados existentes.
- Estratégia de migração.
- Estratégia de rollback.

Testes que envolvam gravação de dados devem utilizar um ambiente ou conjunto de dados de teste autorizado.

---

## 12. ETAPA 01 — Auditoria técnica

Esta é a primeira etapa do trabalho.

**Nesta etapa, trabalhe exclusivamente em modo de análise.**

Não modifique arquivos do projeto.

Não instale dependências.

Não execute migrations.

Não altere configurações.

Não inicie a implementação.

### 12.1. Estrutura do projeto

Analise:

- Estrutura de diretórios.
- Organização de arquivos.
- Arquitetura do backend.
- Dependências e versões utilizadas.
- Scripts disponíveis.
- Configurações de desenvolvimento.
- Sistema de templates.
- Renderização HTML.
- Configuração do Tailwind CSS.
- Utilização do HTMX.
- Scripts JavaScript.
- Componentes existentes.
- Recursos estáticos.
- Testes existentes.

### 12.2. Backend e regras de negócio

Identifique:

- Rotas.
- Endpoints.
- Controllers.
- Services.
- Models.
- Middlewares.
- Validações.
- Tratamento de erros.
- Regras de negócio.
- Funcionalidades efetivamente implementadas.

### 12.3. Banco de dados

Analise:

- Schema MySQL.
- Tabelas existentes.
- Relacionamentos.
- Chaves primárias.
- Chaves estrangeiras.
- Estruturas de persistência.
- Registros de treino.
- Estruturas relacionadas a usuários.
- Estado atual da implementação de autenticação.
- Limitações existentes.

Priorize a leitura dos arquivos de schema, migrations e models existentes.

Não execute operações de escrita.

### 12.4. Integração com a API Go

Analise:

- URL e porta configuradas para desenvolvimento.
- Serviços responsáveis pela integração.
- Endpoints utilizados.
- Métodos HTTP.
- Parâmetros.
- Estruturas de resposta.
- Tratamento de erros.
- Funcionalidades não documentadas publicamente.
- Recursos reutilizáveis na nova interface.

Crie uma matriz de integração contendo:

- Funcionalidade.
- Endpoint.
- Método HTTP.
- Serviço responsável.
- Parâmetros enviados.
- Estrutura de resposta.
- Local de utilização no projeto.
- Presença ou ausência na documentação pública.
- Possibilidade de reutilização.

Não invente informações que não possam ser verificadas.

### 12.5. Infraestrutura

Identifique, exclusivamente para fins de conhecimento:

- Estrutura Docker existente.
- Serviços envolvidos.
- Configurações de ambiente.
- Comandos de desenvolvimento.
- Dependências entre serviços.

Não realize alterações nessa infraestrutura.

---

## 13. ETAPA 02 — Análise integral do protótipo

Analise o HTML V46 e a documentação de UI/UX.

Mapeie:

- Design tokens.
- Componentes.
- Estrutura de layout.
- Responsividade.
- Modos claro e escuro.
- Tipografia.
- Assets.
- Iconografia.
- Animações.
- Microinterações.
- Arquitetura da informação.
- Sitemap.
- Fluxos de navegação.
- Estados interativos.
- Funcionalidades simuladas.
- Utilização de localStorage.
- Dados fictícios.
- Dependências externas.

Identifique as principais áreas da aplicação:

### Treino

- Calendário de treino.
- Seleção de datas.
- Planejamento diário.
- Rotinas.
- Lista de exercícios.
- Informações do treino.
- Acesso à execução.
- Finalização do treino.
- Registro individual de exercícios.

### Execução de treino

- Exercícios.
- Séries.
- Repetições.
- Cargas.
- Cronômetro geral.
- Cronômetro de descanso.
- Pausa e retomada.
- Progresso.
- Finalização.

### Biblioteca

- Pesquisa de exercícios.
- Filtros.
- Categorias.
- Grupos musculares.
- Demonstrações.
- Informações anatômicas.
- Descrições.
- Favoritos.
- Inclusão de exercícios no treino.

### Evolução

- Indicadores de desempenho.
- Volume de treino.
- Frequência.
- Consistência.
- Gráficos.
- Filtros de período.
- Calendário de frequência.
- Histórico.

### Perfil

- Informações pessoais.
- Metas.
- Conquistas.
- Rotinas.
- Preferências.

### Configurações

- Aparência.
- Preferências de treino.
- Configurações de descanso.
- Demais recursos disponíveis no protótipo.

Confirme essa relação diretamente no HTML.

Não considere automaticamente todas essas funcionalidades como requisitos já implementados no backend.

---

## 14. ETAPA 03 — Matriz de diferenças funcionais

Compare o sistema atual com o protótipo V46.

Classifique cada funcionalidade como:

- Existente e reutilizável.
- Existente, necessitando adaptação visual.
- Existente, necessitando adaptação funcional.
- Parcialmente implementada.
- Não implementada.
- Dependente da API Go.
- Dependente de alteração no banco de dados.
- Dependente de decisão técnica.
- Dependente de recurso visual ausente.

Para cada funcionalidade, informe:

1. Estado atual.
2. Comportamento esperado conforme o protótipo.
3. Arquivos e serviços envolvidos.
4. Possibilidade de reutilização.
5. Dependências.
6. Complexidade estimada.
7. Riscos.
8. Estratégia recomendada.

Separe claramente o trabalho de redesign visual do trabalho de implementação de novas funcionalidades.

---

## 15. ETAPA 04 — Plano de migração

Após concluir a auditoria e a análise das referências, proponha um plano incremental de desenvolvimento.

Considere, inicialmente, a seguinte sequência:

### Fase 1 — Preparação

- Validar a arquitetura existente.
- Identificar recursos reutilizáveis.
- Organizar a estratégia de implementação.
- Verificar a disponibilidade dos assets e fontes.

### Fase 2 — Design system

- Extrair tokens do protótipo.
- Configurar a identidade visual no Tailwind.
- Implementar componentes reutilizáveis.
- Estabelecer padrões tipográficos.
- Estruturar os temas claro e escuro.

### Fase 3 — Layout global

- Cabeçalho desktop.
- Navegação mobile.
- Estrutura responsiva.
- Containers.
- Espaçamentos.
- Sistema de páginas.
- Configurações de aparência.

### Fase 4 — Migração das funcionalidades existentes

Migrar as telas existentes utilizando os dados e serviços reais do projeto.

A ordem deverá considerar as dependências identificadas na auditoria.

### Fase 5 — Evolução funcional

Implementar progressivamente as funcionalidades ausentes, após aprovação.

Incluindo, quando necessário:

- Usuários.
- Autenticação.
- Perfil.
- Persistência individualizada.
- Metas.
- Conquistas.
- Rotinas.
- Histórico.
- Indicadores.
- Demais funcionalidades identificadas no protótipo.

Não presuma que todas essas funcionalidades serão implementadas simultaneamente.

### Fase 6 — Validação

- Fidelidade visual.
- Responsividade.
- Usabilidade.
- Acessibilidade.
- Integração com HTMX.
- Integração com a API Go.
- Persistência no MySQL.
- Tratamento de erros.
- Testes funcionais.
- Testes de regressão.
- Performance.

### Fase 7 — Preparação para produção

Esta fase deverá permanecer bloqueada até autorização explícita.

Poderá contemplar, posteriormente:

- Revisão da infraestrutura.
- Atualização da imagem Docker.
- Validação do ambiente.
- Preparação para publicação.

Não execute nenhuma dessas operações durante as fases anteriores.

A sequência apresentada é uma proposta inicial. Ajuste-a conforme as dependências reais identificadas na auditoria, justificando eventuais alterações.

---

## 16. Autonomia durante o desenvolvimento

Após a aprovação explícita da auditoria e do plano de implementação, você poderá desenvolver autonomamente dentro do escopo autorizado.

### Ações permitidas

- Ler e analisar o código.
- Criar componentes necessários ao redesign.
- Modificar templates HTML.
- Implementar estilos utilizando Tailwind CSS.
- Implementar interações utilizando HTMX.
- Implementar comportamentos utilizando JavaScript nativo.
- Reutilizar serviços e endpoints existentes.
- Adaptar estruturas de apresentação.
- Executar testes locais não destrutivos.
- Corrigir erros decorrentes das próprias alterações.
- Refatorar componentes relacionados à etapa aprovada, quando necessário.

Não solicite autorização para cada pequena alteração de HTML, CSS ou componente dentro de uma etapa já aprovada.

### Ações que exigem autorização

- Instalação de novas dependências.
- Atualização relevante de dependências.
- Alterações estruturais no backend.
- Alterações no schema MySQL.
- Execução de migrations.
- Alterações em contratos da API.
- Implementação de funcionalidades fora do escopo aprovado.
- Alterações em configurações sensíveis.
- Criação de commits.
- Decisões que modifiquem a arquitetura original.

### Ações bloqueadas

- Modificações na infraestrutura Docker.
- Alterações na API Go.
- Modificação de outras branches.
- Merge.
- Rebase.
- Push.
- Deploy.
- Publicação.
- Operações destrutivas.

Caso exista um impedimento técnico fora da sua autonomia, documente-o e apresente alternativas ao responsável.

---

## 17. Critérios de aceitação

Uma implementação não deverá ser considerada concluída apenas porque o código executa sem erros.

Para cada etapa, valide:

### Interface

- Fidelidade ao protótipo V46.
- Hierarquia visual.
- Tipografia correta.
- Cores corretas.
- Espaçamentos.
- Alinhamentos.
- Proporções.
- Estados interativos.
- Modo claro.
- Modo escuro.
- Layout mobile.
- Layout tablet.
- Layout desktop.

### Funcionalidade

- Integração com dados reais.
- Funcionamento das rotas.
- Requisições HTMX.
- Atualizações parciais.
- Tratamento de erros.
- Estados de carregamento.
- Persistência adequada.
- Ausência de regressões nas funcionalidades existentes.

### Qualidade técnica

- Código organizado.
- Componentes reutilizáveis.
- Ausência de duplicações desnecessárias.
- Compatibilidade com a stack.
- Segurança.
- Performance.
- Acessibilidade.
- Ausência de erros no console, quando verificável.

### Validação visual

Sempre que o ambiente permitir, execute a aplicação localmente e compare a renderização real com o protótipo HTML.

Utilize capturas de tela para comparar diferentes resoluções.

Não declare fidelidade visual completa sem realizar uma validação visual.

Caso não seja possível executar o navegador ou realizar determinado teste, informe essa limitação.

---

## 18. Relatórios de desenvolvimento

Ao finalizar cada etapa autorizada, apresente:

1. Objetivo da etapa.
2. Resumo das alterações.
3. Arquivos criados.
4. Arquivos modificados.
5. Funcionalidades implementadas.
6. Componentes reutilizados.
7. Decisões técnicas relevantes.
8. Testes realizados.
9. Resultados dos testes.
10. Problemas identificados.
11. Pendências.
12. Próxima etapa recomendada.

Diferencie claramente:

- Funcionalidades implementadas.
- Funcionalidades testadas.
- Funcionalidades ainda não validadas.
- Funcionalidades pendentes.

Não declare como concluído algo que não foi implementado ou testado.

---

## 19. Entrega esperada da auditoria inicial

Antes de iniciar qualquer implementação, apresente um relatório contendo:

1. Resumo executivo do projeto atual.
2. Diagnóstico da arquitetura.
3. Estrutura de diretórios.
4. Dependências e versões.
5. Mapa de rotas.
6. Mapa de serviços.
7. Mapa do banco de dados.
8. Estado atual do gerenciamento de usuários.
9. Mapa de integração com a API Go.
10. Endpoints documentados e não documentados.
11. Funcionalidades existentes.
12. Funcionalidades ausentes.
13. Análise do protótipo V46.
14. Inventário de componentes visuais.
15. Design tokens identificados.
16. Inventário de assets e fontes.
17. Matriz de diferenças funcionais.
18. Estratégia de utilização do HTMX.
19. Estratégia de implementação com Tailwind CSS.
20. Plano de migração incremental.
21. Dependências entre etapas.
22. Riscos técnicos.
23. Critérios de aceitação.
24. Estratégia de testes.
25. Decisões que precisam de aprovação.

Baseie o diagnóstico em evidências encontradas no código.

Sempre que possível, informe os caminhos dos arquivos relevantes.

Não invente funcionalidades, estruturas ou resultados.

Caso algum arquivo de referência não esteja disponível, informe exatamente qual arquivo está ausente e qual impacto isso possui na migração.

---

## 20. Instrução final

Considere todas as instruções deste documento como um único conjunto de requisitos obrigatórios.

As restrições de stack, integração com a API Go, infraestrutura, segurança e controle de versão deverão permanecer válidas durante todo o projeto.

O objetivo principal é transformar o sistema existente na nova Prumo, preservando a qualidade técnica do projeto original e reproduzindo fielmente o design desenvolvido na V46.

As prioridades são:

1. Fidelidade visual.
2. Integridade funcional.
3. Preservação da stack tecnológica.
4. Reutilização da arquitetura existente.
5. Segurança dos dados.
6. Qualidade e manutenção do código.
7. Desenvolvimento incremental.
8. Controle do responsável sobre infraestrutura e versionamento.

**INICIE AGORA EXCLUSIVAMENTE PELA AUDITORIA TÉCNICA E ANÁLISE DOS MATERIAIS DE REFERÊNCIA.**

Não altere nenhum arquivo nesta primeira etapa.

Não implemente funcionalidades.

Não instale dependências.

Não execute migrations.

Não modifique Docker.

Não realize commits, merges ou pushes.

Apresente o diagnóstico completo e o plano de implementação.

Aguarde a aprovação explícita do responsável antes de iniciar o desenvolvimento.
