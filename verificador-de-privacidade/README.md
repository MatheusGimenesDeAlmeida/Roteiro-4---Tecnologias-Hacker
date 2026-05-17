Extensão validada em ambiente controlado

# Verificador de Privacidade

Extensão para Firefox que monitora rastreadores, fingerprinting de navegador, cookies, Web Storage e ameaças de hijacking em tempo real.

Desenvolvida para o **Roteiro 3** da disciplina **Tecnologias Hacker — Insper (2026)**.

---

## Pré-requisitos

- [Mozilla Firefox](https://www.mozilla.org/firefox/) 78 ou superior
- [Git](https://git-scm.com/) para clonar o repositório

---

## Obtendo o código

Clone o repositório e entre na pasta da extensão:

```bash
git clone https://github.com/<seu-usuario>/Roteiro-4---Tecnologias-Hacker.git
cd Roteiro-4---Tecnologias-Hacker/verificador-de-privacidade
```

---

## Como instalar no Firefox

1. Abra o Firefox e acesse `about:debugging`
2. Clique em **Este Firefox** no menu lateral
3. Clique em **Carregar extensão temporária...**
4. Navegue até a pasta `verificador-de-privacidade/` e selecione o arquivo `manifest.json`
5. O ícone 🛡 aparecerá na barra de ferramentas

> A extensão temporária é descarregada quando o Firefox fecha. Para uso contínuo durante o desenvolvimento, mantenha a aba `about:debugging` aberta.

---

## Como atualizar após mudanças no código

Se você modificar algum arquivo e quiser recarregar a extensão sem fechar o Firefox:

1. Acesse `about:debugging` → **Este Firefox**
2. Localize **Verificador de Privacidade**
3. Clique em **Recarregar**

---

## Como usar

1. Navegue para qualquer site
2. Clique no ícone 🛡 na barra de ferramentas
3. Explore as abas:
   - **Resumo** — Privacy Score e contadores rápidos
   - **Terceiros** — Domínios externos que receberam requisições
   - **Storage** — Dados em localStorage, sessionStorage e IndexedDB
   - **Cookies** — Todos os cookies classificados
   - **Fingerprint** — Tentativas de canvas/WebGL/audio fingerprinting
   - **Ameaças** — Redirecionamentos e hooks suspeitos
4. Use **✕ Limpar** para resetar as detecções da aba atual

---

## Metodologia do Privacy Score

O score começa em **100** e penalidades são subtraídas conforme atividades suspeitas são detectadas. O mínimo é 0 e o máximo é 100.

Cada categoria tem um **cap máximo** — muitas ocorrências do mesmo tipo não penalizam indefinidamente, evitando distorções em sites muito rastreados.

### Penalidades por categoria

| Categoria                         | Condição                    | Penalidade        |
|-----------------------------------|-----------------------------|-------------------|
| **Domínios de terceira parte**    | 1 – 5 domínios únicos       | −5 pts            |
|                                   | 6 – 20 domínios únicos      | −10 pts           |
|                                   | 21 – 50 domínios únicos     | −15 pts           |
|                                   | 51 + domínios únicos        | −20 pts           |
| **Fingerprinting detectado**      | Qualquer tipo (canvas/WebGL/audio) | −15 pts (fixo) |
| **Cookies de terceira parte**     | Ao menos 1 cookie de 3ª parte | −10 pts (fixo)  |
| **Storage externo**               | Ao menos 1 entrada de domínio externo | −5 pts (fixo) |
| **Ameaças / hijacking**           | Ao menos 1 ameaça detectada | −15 pts (fixo)    |
| **Supercookies (HSTS / ETag)**    | Por domínio único (cap em 2) | −8 pts cada, máx −16 pts |

### Classificação

| Faixa     | Classificação |
|-----------|---------------|
| 80 – 100  | 🟢 Seguro      |
| 50 – 79   | 🟡 Moderado    |
| 20 – 49   | 🟠 Arriscado   |
| 0 – 19    | 🔴 Perigoso    |

---

## Sites para validação de cada entregável

| Entregável              | Sites recomendados                                        |
|-------------------------|-----------------------------------------------------------|
| Domínios de terceira parte | Qualquer site com publicidade (ex: uol.com.br)         |
| Hijacking/Hooking       | Sites com redirecionamentos agressivos                    |
| Web Storage / IndexedDB | https://www.html5rocks.com, qualquer SPA com login       |
| Cookies                 | https://www.google.com, qualquer e-commerce              |
| Fingerprinting          | https://fingerprintable.org, https://amiunique.org, https://coveryourtracks.eff.org |
| Privacy Score           | Todos os acima                                            |

---

## Estrutura de arquivos

```
verificador-de-privacidade/
├── manifest.json          ← Manifesto V2 da extensão
├── verificador_de_privacidade.js     ← Content script (injetado nas páginas)
├── background.js          ← Monitoramento de rede e cookies
├── popup.html             ← Interface do popup
├── popup.js               ← Lógica do popup
├── popup.css              ← Estilos dark mode
├── README.md              ← Este arquivo
└── validacao.txt          ← Data de início: 2026-05-14
```

---

## Tecnologias utilizadas

- **WebExtensions API** (Firefox, Manifest V2)
- `browser.webRequest` — interceptação de requisições de rede
- `browser.cookies` — acesso e classificação de cookies
- `browser.storage.local` — persistência de estado
- `browser.tabs` — rastreamento por aba
- `browser.runtime.sendMessage` — comunicação entre scripts
- **MutationObserver** — detecção de scripts injetados no DOM
- **Prototype hooking** — interceptação de Canvas, WebGL, AudioContext, Storage
- CSS puro, sem frameworks externos
