# Pedidos com IA (MVP)
- A variável GROQ_API_KEY deve existir no ambiente do backend Vercel. Não é pública nem versionada.
- Operação > IA: selecione estabelecimento ativo e data, cole a lista de itens (sem dados pessoais), interprete, revise todas as linhas e confirme.
- POST /api/ai-orders usa a autenticação e a proteção administrativa existentes. Consulta o catálogo ativo com o cliente autenticado, envia índices compactos à Groq e valida a resposta. Não grava pedidos nem cria produtos.
- A confirmação usa POST /api/orders e save_order, sem alterações no banco. O pedido tem status open e segue os fluxos normais. Não é necessário migration.
- Itens desconhecidos, quantidades e unidades ausentes exigem resolução manual. Preços são opcionais. A IA pode omitir ou interpretar incorretamente; confira o texto original.
- Limites do MVP: até 6000 caracteres, 100 itens, 1000 registros por catálogo (catálogos no limite são rejeitados), 24000 caracteres no contexto, timeout 45s. A cota do provedor é compartilhada; configure o plano gratuito e limites de gasto na Groq. Não há cobrança ou fallback automático no código.
- O rascunho permanece em memória durante a sessão da página; sair exige confirmação. Reinterpretar substitui as revisões. Não há histórico persistente de chat ou aprendizagem de apelidos nesta versão.
- Erro de salvamento exige conferência da lista antes de liberar nova tentativa, pois a API de pedidos existente não fornece uma chave de idempotência.
- Verificação: npm run typecheck; npm test; npm run build; teste manual com mensagens anonimizadas no preview (variável também no ambiente Preview). Conferir Pedidos, Mercadorias e Rotas para a mesma data. Não use pedidos reais no ambiente de teste.
