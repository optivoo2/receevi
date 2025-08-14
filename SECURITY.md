# Política de Segurança

- Reporte vulnerabilidades via issues privadas ou e-mail da equipe.
- Nunca inclua segredos nos commits. O CI executa **Gitleaks**.
- Dependências são atualizadas via **Dependabot**.
- Análise estática com **CodeQL** em cada PR.
- Dockerfiles são verificados com **Hadolint** e vulnerabilidades com **Trivy**.

## Suporte de Versões
- Utilizamos `semantic-release` (planejado) para versionamento e changelog.
