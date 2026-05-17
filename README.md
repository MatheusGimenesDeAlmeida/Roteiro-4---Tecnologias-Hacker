# Roteiro 4 — Tecnologias Hacker

Extensão para navegador Firefox para detecção de ameaças à privacidade e rastreamento em cliente web.

Desenvolvida para a disciplina **Tecnologias Hacker** do **Insper (2026)**.

---

## Sobre o projeto

O **Verificador de Privacidade** é uma WebExtension para Firefox que monitora em tempo real:

- Domínios de terceira parte que recebem requisições da página
- Tentativas de browser fingerprinting (Canvas, WebGL, AudioContext)
- Uso de Web Storage (localStorage, sessionStorage, IndexedDB)
- Cookies classificados por parte e persistência
- Supercookies via HSTS e ETag
- Ameaças de hijacking e hooking (redirecionamentos, scripts injetados, sobrescrita de nativos)

Tudo consolidado em um **Privacy Score** de 0 a 100 exibido no popup da extensão.

---

## Estrutura do repositório

```
Roteiro-4---Tecnologias-Hacker/
├── README.md                        ← este arquivo
└── verificador-de-privacidade/      ← código da extensão
    ├── manifest.json
    ├── verificador_de_privacidade.js
    ├── background.js
    ├── popup.html
    ├── popup.js
    ├── popup.css
    ├── icons/
    └── README.md                    ← documentação detalhada da extensão
```

---

## Instalação rápida

### 1. Clone o repositório

```bash
git clone https://github.com/<MatheusGimenesDeAlmeida>/Roteiro-4---Tecnologias-Hacker.git
cd Roteiro-4---Tecnologias-Hacker
```

### 2. Carregue no Firefox

1. Abra o Firefox e acesse `about:debugging`
2. Clique em **Este Firefox**
3. Clique em **Carregar extensão temporária...**
4. Selecione `verificador-de-privacidade/manifest.json`

O ícone 🛡 aparecerá na barra de ferramentas.

---

## Uso básico

1. Navegue para qualquer site
2. Clique no ícone 🛡 na barra de ferramentas
3. Explore as abas: **Resumo**, **Terceiros**, **Storage**, **Cookies**, **Fingerprint**, **Ameaças**
4. Use **✕ Limpar** para zerar as detecções da aba atual

Para documentação completa, metodologia do Privacy Score e sites de validação, consulte o [`verificador-de-privacidade/README.md`](verificador-de-privacidade/README.md).

---

## Requisitos

- Mozilla Firefox 78+
- Sem dependências externas (zero npm, zero CDN)
