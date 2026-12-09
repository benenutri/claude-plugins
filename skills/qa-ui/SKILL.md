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

## 1. Mapear telas

- Com código: leia o router (react-router, Next `app/`/`pages/`, vue-router etc.) e o diff da entrega (`git diff --stat` contra a branch base) para priorizar as telas tocadas. Ache o design system (tokens no tailwind config, theme, CSS vars) — valores fora dele são achado.
- **Projeto Benenutri:** a norma visual é a skill `benenutri:design`. Leia [../design/SKILL.md](../design/SKILL.md) seção "Revisar" e [../design/assets/design.md](../design/assets/design.md) §5 (cores), §13 (movimento e acessibilidade) e §14 (checklist). Cada anti-padrão de lá encontrado na tela é achado **Alto** (reprova revisão); outro desvio do `design.md` é **Médio**. Confira também o tema escuro.
- Sem código: navegue pelo menu/links a partir da home, mesma origem, até ~30 telas.
- Liste telas e estados a forçar: vazio, carregando, erro da API, lista longa, texto longo.

## 2. Cada tela × viewport (375×812, 768×1024, 1440×900)

1. Navegue e espere o conteúdo carregar.
2. **Console:** erros JS, warnings do framework (key, hydration, prop types). **Rede:** respostas 4xx/5xx e requisições falhas.
3. **Rode [audit.js](audit.js)** (leia o arquivo e execute o conteúdo como expressão; se a ferramenta exige função, envie `() => ` + conteúdo). Ele devolve achados medidos: scroll horizontal, elemento vazando, texto cortado, imagem quebrada, sobreposição, elemento coberto, alvo de toque pequeno, sem nome acessível, contraste baixo, `undefined`/`NaN`/chave i18n crua na tela, id duplicado.
4. **Screenshot + revisão visual** com a checklist da seção 4. O script pega o mensurável; o olho pega o resto. Confirme cada achado do script no screenshot antes de reportar (é heurístico).
5. Role a página inteira; repita o passo 3 em páginas longas depois de rolar (lazy load, header fixo cobrindo conteúdo).

## 3. Testar funções

Em cada tela, cada controle: botão, link, aba, menu, dropdown, modal, accordion, paginação, filtro, busca, upload.

- Clique e confirme o efeito esperado (navega, abre, fecha, atualiza dados, mostra toast). Modal fecha por X, Esc e clique fora; foco volta ao gatilho.
- **Formulários:** enviar vazio (validação aparece no campo certo, mensagem diz o que fazer), dado inválido, dado válido (só em ambiente de teste). Botão desabilita durante o envio (sem duplo envio). Erro da API vira mensagem, não tela branca.
- **Teclado:** Tab percorre em ordem lógica, foco sempre visível, Enter/Espaço acionam, sem armadilha de foco.
- **Navegação:** voltar, recarregar e abrir a URL direto (deep link) mantêm estado coerente.
- Após cada ação, cheque console e rede de novo.

## 4. Checklist UX/UI

- **Layout:** alinhamento em grid; espaçamentos seguem uma escala consistente; nada cortado, sobreposto ou vazando; sem scroll horizontal no mobile; header/footer fixos não cobrem conteúdo; ordem visual = ordem de leitura.
- **Tipografia:** hierarquia clara (título > subtítulo > corpo); poucos tamanhos por bloco; linhas de 45–90 caracteres; texto truncado tem tooltip ou forma de ver completo.
- **Cor e contraste:** texto 4.5:1, texto grande e ícones/bordas de controle 3:1; estado (erro, sucesso, selecionado) nunca só por cor.
- **Componentes:** estados hover, focus, active, disabled e loading existem e são consistentes; o mesmo componente tem a mesma aparência em todas as telas; ícones alinhados ao texto; imagens sem distorção.
- **Feedback (Nielsen):** status do sistema visível (loading, salvo, erro); ações destrutivas pedem confirmação; mensagens de erro dizem o que fazer; empty states orientam o próximo passo; desfazer quando possível.
- **Conteúdo:** sem `undefined`, `null`, `NaN`, lorem ipsum, chave de i18n crua; datas `dd/mm/aaaa`, moeda `R$ 1.234,56`, números no padrão pt-BR; textos sem erro de ortografia.
- **Mobile:** alvos ≥ 24px (ideal 44px); inputs com `type`/`inputmode` corretos; nada depende de hover; teclado virtual não cobre o campo ativo.
- **Acessibilidade básica:** todo controle tem nome; imagens informativas com `alt`; labels associados aos campos; landmarks e headings em ordem.

## 5. Relatório

Grave `qa-report.md` na raiz do projeto (ou na pasta atual):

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
- Não corrija nada sem o usuário pedir. Ao final, ofereça corrigir os críticos e altos.
