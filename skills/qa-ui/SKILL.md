---
name: qa-ui
description: QA pós-entrega de frontend. Percorre as telas em mobile/tablet/desktop, testa botões, formulários e fluxos, e encontra componentes quebrados, bugs visuais e desvios de UX/UI (layout, contraste, acessibilidade, consistência, feedback). Gera qa-report.md com severidade e sugestão de correção. Use ao terminar uma entrega de tela/feature, antes de publicar, ou quando pedirem "QA", "testar as telas", "revisar layout", "validar UX/UI".
argument-hint: "[url do app] [telas ou fluxo a focar]"
---

# QA de UI pós-entrega

Entrada: `$ARGUMENTS` (URL e/ou escopo). Sem URL: procure o dev server do projeto (`package.json` scripts, `.claude/launch.json`) e suba-o; se não houver, pergunte.

## 0. Preparar

- **Browser:** use a ferramenta que existir, nesta ordem: chrome-devtools MCP, Playwright MCP, browser embutido (`mcp__Claude_Browser__*`), Claude in Chrome. Precisa de: navegar, redimensionar, screenshot, executar JS, console e rede.
- **Ambiente:** ações que gravam dados (salvar, enviar, excluir, pagar) só em localhost/staging. Em produção, apenas navegar e ler. Na dúvida, pergunte.
- **Login:** use credenciais de teste do projeto (seed, `.env.example`, fixtures) ou peça para o usuário logar no browser. Nunca digite senha real.
- **Servidor de outra sessão:** se o dev server/simulador já está rodando por outra sessão, não derrube; suba uma instância própria em outras portas (variáveis de porta e banco do projeto) e devolva o `.claude/launch.json` ao original no fim.
- **Script longo no browser:** se a ferramenta não aceita colar o `audit.js` inteiro, copie-o para a pasta pública do dev server (ex.: `frontend/public/__qa-audit.js`), rode `eval(await (await fetch('/__qa-audit.js')).text())` e apague o arquivo ao terminar.

## 1. Mapear telas

- Com código: leia o router (react-router, Next `app/`/`pages/`, vue-router etc.) e o diff da entrega (`git diff --stat` contra a branch base) para priorizar as telas tocadas. Ache o design system (tokens no tailwind config, theme, CSS vars) — valores fora dele são achado.
- **Escopo:** QA de uma feature cobre a tela dela **e** os componentes compartilhados que ela usa (abas, diálogo, botão) — o defeito do componente aparece em todas as telas, então reporte uma vez, apontando o arquivo do componente.
- **Projeto Benenutri:** a norma visual é a skill `benenutri:design`. Leia [../design/SKILL.md](../design/SKILL.md) seção "Revisar" e [../design/assets/design.md](../design/assets/design.md) §5 (cores), §13 (movimento e acessibilidade) e §14 (checklist). Cada anti-padrão de lá encontrado na tela é achado **Alto** (reprova revisão); outro desvio do `design.md` é **Médio**. Confira também o tema escuro.
- Sem código: navegue pelo menu/links a partir da home, mesma origem, até ~30 telas.
- Liste telas e estados a forçar: vazio, carregando, erro da API, lista longa, texto longo.

## 2. Cada tela × viewport (375×812, 768×1024, 1440×900)

1. Navegue e espere o conteúdo carregar.
2. **Console:** erros JS, warnings do framework (key, hydration, prop types). **Rede:** respostas 4xx/5xx e requisições falhas.
3. **Rode [audit.js](audit.js)** (leia o arquivo e execute o conteúdo como expressão; se a ferramenta exige função, envie `() => ` + conteúdo). Ele devolve achados medidos: scroll horizontal, elemento vazando, texto cortado, imagem quebrada, sobreposição, elemento coberto, alvo de toque pequeno, sem nome acessível, contraste baixo, `undefined`/`NaN`/chave i18n crua na tela, id duplicado, e a composição: controle cortado por container (`cortado-por-container`), texto por baixo de botão (`texto-sob-controle`), campo sozinho na última linha da grade (`campo-sozinho`), ações caindo em duas linhas no desktop (`acoes-quebradas`), item esticado que joga a faixa de filtros para várias linhas (`item-esticado`) e anel de foco empilhado (`foco-empilhado`); o conteúdo: número/texto saindo do cartão (`vaza-da-caixa`), texto em várias linhas cortado sem "ver mais" (`clamp-sem-ver-mais`), rótulo curto quebrado (`rotulo-quebrado`), parágrafo inteiro em negrito (`negrito-longo`), coluna estreita demais para texto corrido (`linha-curta`) e o mesmo dado duas vezes na mesma caixa (`dado-repetido`); e as listas: coluna sem dado em nenhuma linha (`coluna-vazia`), todas as linhas esmaecidas (`linhas-todas-apagadas`) e 25+ itens sem busca nem paginação (`lista-longa-sem-busca`). Com diálogo aberto, ele mede só o diálogo.
4. **Screenshot + revisão visual** com a checklist da seção 4. O script pega o mensurável; o olho pega o resto. Confirme cada achado do script no screenshot antes de reportar (é heurístico).
5. **Tema escuro:** ligue pelo controle do próprio app (botão de tema), nunca acrescentando `.dark` à mão — a troca do app mexe em mais coisa e a injeção dá contraste falso. Rode o script de novo no escuro.
6. Role a página inteira; repita o passo 3 em páginas longas depois de rolar (lazy load, header fixo cobrindo conteúdo).

## 3. Testar funções

Em cada tela, cada controle: botão, link, aba, menu, dropdown, modal, accordion, paginação, filtro, busca, upload.

- Clique e confirme o efeito esperado (navega, abre, fecha, atualiza dados, mostra toast). Modal fecha por X, Esc e clique fora; foco volta ao gatilho.
- **Foco se testa com clique de verdade** (ação `click` do browser, por ref ou coordenada), não com `el.click()` via JS: o clique programático não move o foco e o teste de "foco volta ao gatilho" dá falso positivo ou falso negativo. Para cada diálogo: clique no gatilho, Esc, e confira `document.activeElement` = o gatilho.
- **Teclado nas abas e no foco:** leve o foco por teclado (Tab/setas) e tire screenshot ampliado do item focado — o anel tem que ser **um só** (anel duplo = `ring` + `outline`/borda empilhados).
- **Formulários:** enviar vazio (validação aparece no campo certo, mensagem diz o que fazer), dado inválido, dado válido (só em ambiente de teste). Botão desabilita durante o envio (sem duplo envio). Erro da API vira mensagem, não tela branca.
- **Teclado:** Tab percorre em ordem lógica, foco sempre visível, Enter/Espaço acionam, sem armadilha de foco.
- **Navegação:** voltar, recarregar e abrir a URL direto (deep link) mantêm estado coerente.
- Após cada ação, cheque console e rede de novo.

## 4. Checklist UX/UI

- **Composição (apontado por usuário, vale sempre):**
  - Barra de ações e cabeçalho de registro (seletor, status, metadados, botões) ficam **numa linha só no desktop** (≥ 1024px); metadado longo trunca com `title` em vez de quebrar. Abaixo de `lg` pode quebrar, mas sem sobrepor nem cortar — confira em 768 e 375 depois de qualquer ajuste de "uma linha".
  - Grade de formulário **sem campo sozinho na linha**: 4 campos não vão em 3 colunas (3 + 1); use 2×2 ou 4 colunas, ou faça o último ocupar a linha toda.
  - Item que pertence a uma faixa (ex.: "+ BU" das abas) fica na mesma linha dela, também no celular.
  - **Faixa de filtros numa linha só no desktop** (seletores, checkbox "esconder…", recarregar): checkbox ou rótulo com `w-full`/`flex-1` empurra o resto para baixo — o item fica do tamanho do conteúdo e a ação de recarregar vai para a direita.
  - **Número nunca corta nem vaza** do cartão/tile (valor em R$, data). Em diálogo ou coluna estreita, KPIs em no máximo 2 colunas (`GradeKpi estreita`), não 4.
  - **Blocos de texto corrido em diálogo** (resumo, pré-leitura, histórico) vão um abaixo do outro; lado a lado só para campos curtos.
- **Listas e tabelas (apontado por usuário):**
  - Texto cortado em várias linhas tem **"ver mais" visível** que abre o texto todo (e "ver menos"); `title` não conta — não aparece no toque e ninguém descobre.
  - Lista longa (dezenas/centenas de itens): **busca** (sem acento nem caixa, por nome ou número) e **o que importa primeiro** (ex.: itens no escopo antes dos fora).
  - Coluna sem dado em nenhuma linha some; não esmaeça todas as linhas (esmaecer serve para destacar o resto).
  - Descrição que repete outra coluna ("LOTE 1 - ITEM 2:" com Nº 2 ao lado) é separada: o lote vira metadado, o **nome** fica em destaque e o detalhe em peso normal — nunca o parágrafo inteiro em negrito. Rótulo curto ("lote 1") não quebra linha.
  - O mesmo dado não aparece duas vezes no mesmo bloco (data no número e de novo na dica): a dica traz outra informação (hora, quanto falta).
- **Tela de decisão (apontado por usuário):** quem decide (participar, aprovar, descartar) vê ali o que pesa — prazo até o evento com "já passou" em alerta, valor, quanto está no escopo, histórico com a contraparte — sem precisar abrir outra tela. Lista "crua" (só título e status) é achado **Médio**. O que já venceu fica separado do que está à frente, com ação em lote quando faz sentido.
- **Semântica:** legenda e rótulo de estado batem com o significado **no contexto**. Componente reaproveitado (ex.: mapa de UFs de "permitidas" usado numa regra "não captar em") precisa de legenda própria ("✓ marcada"), não a do uso original.
- **Layout:** alinhamento em grid; espaçamentos seguem uma escala consistente; nada cortado, sobreposto ou vazando; sem scroll horizontal no mobile; header/footer fixos não cobrem conteúdo; ordem visual = ordem de leitura.
- **Tipografia:** hierarquia clara (título > subtítulo > corpo); poucos tamanhos por bloco; linhas de 45–90 caracteres; texto truncado tem tooltip ou forma de ver completo.
- **Cor e contraste:** texto 4.5:1, texto grande e ícones/bordas de controle 3:1; estado (erro, sucesso, selecionado) nunca só por cor.
- **Componentes:** estados hover, focus, active, disabled e loading existem e são consistentes; o mesmo componente tem a mesma aparência em todas as telas; ícones alinhados ao texto; imagens sem distorção.
- **Feedback (Nielsen):** status do sistema visível (loading, salvo, erro); ações destrutivas pedem confirmação; mensagens de erro dizem o que fazer; empty states orientam o próximo passo; desfazer quando possível.
- **Conteúdo:** sem `undefined`, `null`, `NaN`, lorem ipsum, chave de i18n crua; datas `dd/mm/aaaa`, moeda `R$ 1.234,56`, números no padrão pt-BR; data com hora mostra a hora (formatador que só reconhece `T` perde a hora de `AAAA-MM-DD HH:MM:SS`) e no fuso do usuário (API em UTC vira Brasília); textos sem erro de ortografia.
- **Mobile:** alvos ≥ 24px (ideal 44px); inputs com `type`/`inputmode` corretos; nada depende de hover; teclado virtual não cobre o campo ativo.
- **Acessibilidade básica:** todo controle tem nome; imagens informativas com `alt`; labels associados aos campos; landmarks e headings em ordem.

## 5. Relatório

Grave `qa-report.md` na raiz do projeto (ou na pasta atual). **Se já existe um `qa-report.md` versionado de outra entrega, não sobrescreva:** grave junto dos artefatos da feature (ex.: `docs/artefatos/<feature>/qa-report.md`) ou como `qa-report-<feature>.md`.

```markdown
# QA — <app> — <data>
Veredito: APROVADO | APROVADO COM RESSALVAS | REPROVADO
Telas: N · Viewports: 375 / 768 / 1440 · Achados: X crítico, Y alto, Z médio, W baixo

| # | Sev. | Tela | Viewport | Problema | Evidência | Correção sugerida |
|---|------|------|----------|----------|-----------|-------------------|
| 1 | Crítico | /pedidos | 375 | Botão "Salvar" coberto pelo footer fixo | qa-screens/01.png, `#salvar` | padding-bottom no main = altura do footer (src/Layout.tsx:42) |

## O que foi testado e passou
- ...
```

- **Severidade:** Crítico = função quebrada, crash, perda de dado, fluxo bloqueado. Alto = componente quebrado, layout que impede uso, erro de console em ação do usuário. Médio = bug visual visível, inconsistência, falha de acessibilidade relevante. Baixo = polimento.
- **Veredito:** REPROVADO se houver crítico ou alto; COM RESSALVAS se só médio/baixo.
- Salve screenshots dos achados em `qa-screens/` quando a ferramenta permitir salvar arquivo; senão descreva a evidência.
- Com código, aponte `arquivo:linha` provável da causa.
- Não corrija nada sem o usuário pedir. Ao final, ofereça corrigir os críticos e altos. Exceção: regressão que **você** acabou de introduzir na mesma sessão (ex.: o ajuste pedido quebrou outro viewport) — corrija, registre como "corrigido durante o QA" e reconfira.
- Descarte falso positivo com motivo no relatório: rótulo em caixa alta semibold com ≥ 3:1 (permitido pelo `design.md` §5; o script já ignora), fundo atrás de diálogo aberto, transbordo de poucos px que não aparece.
- **Achado que o usuário aponta e o QA não pegou** é lacuna desta skill: depois de corrigir, proponha acrescentar a checagem ao `audit.js` (com caso em `test/fixture.html`) ou a regra neste checklist.
