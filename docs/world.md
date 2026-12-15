# Mundo da campanha

O mestre altera o mundo e os demais membros consultam a parte pública. A caixa, o estoque e a reputação representam o grupo. O jogador não recebe registros privados, planos de sessão nem o histórico de operações. Uma consequência pública, como o crédito de moedas de uma missão secreta, ainda aparece no saldo do grupo.

## Guia rápido

1. Na campanha, abra **Mundo**. O **Pacote inicial do gênero** é opcional. Ele cria uma facção, uma missão, uma fala, um produto, uma receita, um veículo, uma viagem, uma tabela e uma cena. Alguns gêneros incluem também um desafio ou forma. O pacote tem identificador por gênero e preserva registros de mesmo tipo e nome.
2. Inicie a missão. Em **Diálogos**, conecte uma resposta a outra fala e escolha a resposta durante a sessão. Uma missão vinculada em andamento recebe progresso no primeiro objetivo pendente. Confira os objetivos restantes e conclua a missão para receber as recompensas. Uma dependência de missão exige conclusão prévia. Fale ou conclua uma vez por registro.
3. Em **Lojas**, compre um material com o saldo da campanha. Para fabricar um produto, use **Fabricação**. Informe um material por linha no formato `Ferro:2`. A operação consome os materiais e o custo na mesma revisão. Se a duração for zero, o estoque é atualizado na hora. Caso contrário, avance o relógio para receber o produto. Uma venda rende metade do preço corrente, arredondada para baixo. A reputação na facção da loja influencia os preços. O modo dinâmico acrescenta o efeito da variação do estoque.
4. Em **Clima**, configure a região e o atraso. Ao iniciar uma viagem para a mesma região, aplica-se o maior atraso ativo. Pausar a viagem interrompe apenas seu contador. Eventos recorrentes continuam ocorrendo. Uma despesa sem saldo impede o avanço solicitado por inteiro.
5. Em **Preparação**, registre cenas com hora relativa, categoria e descrição. Alterne entre lista, quadro e linha do tempo. Marque o início e o desfecho da cena durante a sessão.
6. Em **Mapas**, informe uma semente, dimensões e probabilidades de portas e escombros. Revise a prévia e remova paredes se desejar. Salvar cria um BattleMap na mesa virtual, sem substituir o mapa atual. A geração percorre todas as salas em profundidade e abre uma passagem ou porta na árvore de conexão. Portas fechadas exigem interação.
7. **Tabelas** aceita uma linha por resultado no formato `Encontro|3`. **Gerador** combina nome, categoria e semente para produzir um gancho reprodutível. Em **Veículos**, uma manobra consome combustível, impactos atingem primeiro escudos e reparos consomem moedas. A **Rede fictícia** usa desafios abstratos de d20 com alerta em falhas. Só uma forma temporária pode estar ativa por grupo de cada vez.

## Contrato e persistência

- `GET /api/world/{table_id}/` retorna o estado permitido e sua revisão. O estado inicial é virtual até a primeira escrita.
- `POST /api/world/{table_id}/` recebe um comando com revisão obrigatória. Para avançar seis horas a partir da revisão três, envie `{"revision":3,"action":"advance","hours":6}`. O avanço percorre cada hora intermediária, limitado a 744 horas por comando. A unidade, época, dias por mês, meses por ano e horas por dia independem do relógio do servidor.
- `POST /api/world/{table_id}/preview/` produz uma prévia para o mestre sem gravar. Exemplo válido em JSON abaixo.

```json
{"name":"Passagens","seed":"aurora","width":4,"height":3,"doors":25,"density":30,"room":4}
```

O modelo World tem uma chave única por campanha. A versão é comparada e substituída em uma atualização condicional do MongoDB. Se outra alteração venceu, o servidor responde 409 e o cliente recarrega os dados. Nenhuma operação de mundo atualiza automaticamente contas ou inventários particulares. Após gravar, o servidor publica world.updated sem conteúdo do mundo. Cada leitura reaplica a autorização. O agregado suporta 500 registros, até 3 MB na serialização verificada e conserva os 160 últimos eventos operacionais. O estado não substitui auditoria permanente. O salvamento de mapas usa a API de registros em operação separada.

## Validação

`MONGO_DB=world_agent .venv/bin/python backend/manage.py test game.test_world --noinput` foi executado após carregar as variáveis locais com Redis em modo de tarefas síncronas. Foram aprovados seis testes do módulo com MongoDB local. Os testes cobrem isolamento e privacidade, conflito de revisão e economia, fabricação com prazo e falha por estoque, progresso de diálogo e reputação, calendário e viagem com pausa, persistência de mapa gerado e idempotência dos oito pacotes. O ESLint direcionado a World.jsx e WorldMap.jsx passou.

## Limites

As fases 5–9, 10 e 13 estão parcialmente implementadas. Ainda faltam edição completa após criação, árvores condicionais e múltiplos finais, reputação individual, efeitos sobre fichas e integração com o motor de automações Python, clima visual e efeitos contínuos na mesa, estações e ciclos lunares, propriedades e moedas múltiplas, qualidade e reciclagem, combate veicular com tripulação e turnos, poderes compostos, mais estilos de mapas e geradores especializados. O gerador de mapas produz uma grade de salas conectadas e não simula biomas. Os pacotes não atingem os totais de catálogo da fase 13. Os testes deste módulo não validam todos os fluxos de interface, envio concorrente sob carga ou recuperação de snapshots.
