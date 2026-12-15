# Mesa virtual

O mestre escolhe a imagem e a grade na aba Mesa virtual. O painel Interações permite cadastrar um objeto ou uma armadilha nas coordenadas em pixels do mapa. Selecionar um token antes de abrir o formulário preenche a posição inicial.

## Visibilidade

Ative a visão na iluminação e escolha exploração individual, compartilhada ou por equipe. Equipes com nomes iguais compartilham a visão dos tokens de personagens. Quem não tem equipe continua com a visão individual. O backend considera o alcance e a interseção com paredes. Ele filtra as listas de tokens, portas secretas, armadilhas e objetos antes de devolver a projeção. A memória de exploração persiste ao mover e transferir o token, limitada às 8 mil células recentes por escopo. A opção Ver como jogador permite ao mestre escolher um membro para consultar a mesma projeção usada pelo jogador. Não grave segredos na própria imagem de fundo.

## Interações

Use estados separados por vírgulas. As interações alternam estados, acionam luzes e portas vinculadas, aplicam condições e cura ou entregam um item uma única vez. Para vincular uma porta, desenhe-a antes de cadastrar o objeto. As dificuldades são testes simples de d20 e o alcance é medido em células. A interface permite revelar um objeto secreto para jogadores específicos.

A entrada na área circular de uma armadilha ativa seus efeitos se houver cargas e o intervalo de recarga já tiver terminado. Permanecer no interior não a reativa. O jogador seleciona seu token, escolhe Procurar armadilhas e pode tentar desarmar os mecanismos descobertos. O mestre também pode dispará-los manualmente. A dificuldade de resistência evita efeitos quando o teste tem sucesso.

O mestre pode aplicar pulsos, início e fim de turno manualmente ao token selecionado. Estes controles não seguem o relógio em segundo plano. Regiões podem aplicar efeitos ao entrar, sair, atravessar ou mover dentro delas. A prioridade ordena as regiões simultâneas.

## Transferência

Cada conexão tem um sentido. Crie outra para retornar. A opção de confirmação torna a travessia manual. O mestre pode incluir o grupo na área da conexão. O custo desconta PV do token. A origem registra os tokens em trânsito no campo pending_transfer, depois o destino recebe os tokens por identificador e a origem limpa a pendência. Se houver interrupção, use Recuperar transferência na origem. A repetição da recuperação não duplica tokens presentes. Os efeitos em personagens e o diário não fazem parte de uma transação atômica.

## Áudio

O mestre envia WAV PCM 16 bits de até 16 MB e dez minutos, com nome de playlist e até 60 faixas por campanha. Cada faixa pode tocar, pausar, repetir ou parar independentemente. A reprodução é opcional por participante e o volume é local. O áudio é armazenado fora do documento, com leitura autenticada vinculada à campanha. Use material próprio ou licenciado.

## Ficha

Em Exportar PDF, selecione as informações, confira a prévia e use a impressão do navegador com destino Salvar como PDF. Notas são opcionais e começam ocultas.

## Validação e limites

Os testes de backend em game.test_vtt cobrem projeção, objetos, armadilhas, multiplicador de custo e controle de acesso ao áudio. A validação visual e a execução concorrente completa dependem dos testes de integração. Ainda faltam a ligação automática de pulsos ao combate, integrações avançadas dos objetos com missões e automações, restrição de habilidades por terreno e execução de trilhas por eventos narrativos.
