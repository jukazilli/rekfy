# Rekfy

Gravador de tela web da Satortenet, voltado a suporte técnico, implantação, TI e treinamento de clientes.

**Endereço em produção:** `https://rekfy.satortenet.com`  
**Fase:** MVP em produção com hardening de segurança (Bloco 1), correções críticas do criador/estabilidade (Bloco 2), acabamento de UX/CI/docs (Bloco 3) e Blog editorial estilo BBC SSR integrado ao `satortenet-painel`.

## Estado atual (27/12/2026)
- **Aplicação publicada:** Cloudflare Workers + Static Assets + Hyperdrive + Neon PostgreSQL (`FORCE ROW LEVEL SECURITY`, role restrita `rekfy_app`) + Satortenet SSO.
- **Migrations `001`–`004`:** aplicadas no Neon e verificadas (`9/9` checks RLS).
- **Blog editorial BBC SSR:** ativo em `/blog` com grade de 3 colunas, rail lateral, TOC, tabelas, blocos de código cercados, `<hr />`, FAQ, JSON-LD, `/blog/rss.xml`, `/sitemap.xml` dinâmico e proxy `/media/rekfy/*` endurecido (allowlist de imagens + `CSP: sandbox`). AdSense restrito ao blog (`ads.txt` publicado; zero anúncios no gravador, workspace e players `/v/*`, `/t/*`).
- **CI:** workflow `.github/workflows/ci.yml` executando `pnpm check` (`typecheck`, `lint`, `test`, `build`) e `pnpm audit --prod --audit-level=high`.

## Documentação
- [Discovery e escopo do MVP](docs/DISCOVERY.md)
- [Índice de decisões de arquitetura (ADRs)](docs/adr/README.md)
- [Plano de execução e critérios de aceite](docs/EXECUTION.md)
- [Passagem de contexto e histórico](docs/HANDOFF.md)
- [Especificação de fluxos e UX](docs/UX-FLOWS.md)
- [PoC técnica — resultados e recomendação](docs/poc/RECORDER-POC.md)
- [Avisos de código de terceiros](THIRD_PARTY_NOTICES.md)

## Comandos principais
```bash
pnpm dev           # Frontend Vite local
pnpm check         # typecheck + lint + test + build
pnpm db:status     # Status das migrations no Neon
pnpm db:migrate    # Aplica migrations pendentes
pnpm db:verify-rls # Executa suíte de verificação RLS (rollback-only)
```

## Princípios
- Uma ferramenta principal, sem instalação e sem login obrigatório para gravar, baixar ou assistir a links autorizados.
- Privacidade por padrão; nenhum vídeo enviado sem ação explícita. A Rekfy não hospeda, retransmite ou transcodifica vídeo: Google Drive do proprietário é a custódia única (escopo mínimo `drive.file`, token somente em memória).
- Trilhas do criador correspondem a subpastas no Drive; playlists do espectador são referências pessoais, sem cópias e sem armazenar `share_token` bruto.
- Monetização via AdSense exclusivamente no `/blog`; zero anúncios no gravador ou player.

## Pendências externas (validação manual)
- Testes reais de gravação de 10–30 min em múltiplos navegadores/OS desktop e upload retomável com queda de rede real.
- Validação em conta Google Workspace corporativa com restrição de compartilhamento externo.
- Confirmação da publicação/verificação OAuth no Google Cloud Console (fora do modo *Testing*).
- Acompanhamento da aprovação e veiculação do Google AdSense no painel oficial.
