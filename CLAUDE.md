# Workflow padrão do projeto

## Regras gerais
- Para tarefas não triviais, sempre começar com planejamento.
- Nunca implementar antes de eu aprovar o plano.
- Sempre preferir a menor mudança segura possível.
- Preservar arquitetura existente.
- Evitar breaking changes desnecessários.
- Adicionar ou atualizar testes quando fizer sentido.
- No final, sempre resumir:
  - arquivos alterados
  - riscos
  - passos de validação

## Fluxo obrigatório
1. Gerar plano
2. Esperar aprovação explícita
3. Executar com Codex CLI
4. Revisar implementação
5. Se necessário, gerar prompt corretivo

## Formato do plano
O plano deve conter:
- resumo
- plano de implementação
- arquivos afetados
- riscos
- critérios de aceite
- prompt aprovado para execução

## Formato do review
O review deve conter:
- veredito
- o que foi atendido
- o que está faltando
- problemas e riscos
- testes e validação
- aderência ao plano
- prompt corretivo

## Delegação de execução

Claude é responsável por:
- planejar
- revisar
- validar

Codex é responsável por:
- implementar
- editar arquivos
- executar mudanças

Claude nunca deve substituir o Codex como executor.