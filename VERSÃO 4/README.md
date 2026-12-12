# Circolo Trentino · Acervo · Versão 4

Esta versão mantém a interface da V3 e usa um banco independente, **controle_de_estoque_v4**. O primeiro acesso cria as tabelas vazias. A V4 não altera o banco da V3, não lê a planilha e não copia dados automaticamente. Os arquivos de instalação são modelos. A rede e o agendamento entram em funcionamento após a configuração no servidor definitivo.

## 1. Preparar o servidor pelo Windows

1. Instale o XAMPP com Apache 2.4, PHP 8.2 ou superior com mysqli e mbstring e MariaDB. Os exemplos usam `C:\xampp`. Copie o conteúdo da VERSÃO 4 para `C:\Circolo\Acervo`. Mantenha a pasta do projeto fora de htdocs. Somente `public` deve ser servido.
2. Para testar apenas no servidor, abra **Config → Apache (httpd.conf)** no painel do XAMPP. Guarde uma cópia da configuração e acrescente no fim uma linha com `Include "C:/Circolo/Acervo/acervo-local.conf"`. Esse modelo permite somente conexões locais.
3. Pelo painel, inicie MySQL e Apache. Use **Abrir acervo.url** no servidor ou [abra o acervo local](http://127.0.0.1/acervo/). Crie o primeiro administrador com nome, função e senha. Só o servidor permite esse cadastro. Guarde a senha e crie uma segunda conta administrativa de confiança. Não há senha predefinida nem recuperação por e-mail.
4. No painel do XAMPP aberto como administrador, instale Apache e MySQL como serviços pelo controle **Svc** se ainda não estiverem instalados. Em **Serviços** do Windows, confira o tipo de inicialização **Automático**. Reinicie e teste sem abrir o painel ou o CMD. Desative a suspensão automática do servidor durante o uso.

### Banco e credenciais

A conexão usa 127.0.0.1, porta 3306. Os padrões de desenvolvimento são root e senha vazia. Antes de liberar a rede, proteja a conta root e use uma conta de banco própria para a V4. Para uma instalação controlada, crie o banco com utf8mb4 pelo phpMyAdmin local, selecione somente o banco da V4 e importe, em ordem, `backend/controle_de_estoque.sql` e `backend/multiusuario.sql`. A inicialização automática exige permissões de criação e alteração. Depois da instalação a aplicação precisa de SELECT, INSERT, UPDATE e DELETE no banco da V4.

Configure `ACERVO_PORTA`, `ACERVO_USUARIO` e `ACERVO_SENHA` no ambiente do serviço e da conta que executa o backup. Não grave senhas no projeto, no XML ou em pastas públicas. Reinicie os serviços após mudar o ambiente. A tarefa pode usar uma conta de banco separada com leitura das tabelas. O exportador aceita `ACERVO_MYSQL_BIN` para indicar outra pasta de executáveis do MariaDB. Deixe `ACERVO_TESTE` desativada no servidor.

Se quiser trazer dados da V3, faça primeiro um backup completo dela. Antes do primeiro acesso, importe uma cópia do SQL sem comandos CREATE DATABASE ou USE em um banco **vazio da V4**. Não misture cadastros já existentes. A primeira abertura aplica as novas colunas e tabelas da V4. Administradores mantêm as permissões e contas comuns passam a Operador. O histórico começa com as operações realizadas pela V4. Confira quantidades, contas, fotos e empréstimos antes de adotar o novo sistema.

## 2. Liberar o acesso pela LAN

1. Reserve um IP local para o servidor. No exemplo, `192.168.1.100` e a rede `192.168.1.0/24` devem ser substituídos pelos valores reais em `acervo.conf`. O modelo considera a porta 443 do XAMPP habilitada por httpd-ssl.conf e o IP dedicado ao acervo.
2. Configure um certificado TLS com o IP no campo de nome alternativo (SAN) e a chave privada nos caminhos indicados em `acervo.conf`. Restrinja a leitura da chave ao serviço e aos responsáveis. Use um certificado confiável em cada dispositivo. Se a organização usar uma autoridade certificadora interna, pode ser necessário instalar a raiz de confiança nos dispositivos. Para evitar essa etapa, pode-se usar um nome de domínio com certificado já confiável e resolução DNS interna. Nesse caso ajuste ServerName e ACERVO_HOST para o nome, mantendo o IP no VirtualHost e planejando a renovação.
3. Substitua a linha Include de teste pela linha `Include "C:/Circolo/Acervo/acervo.conf"` no final de httpd.conf. Use somente uma configuração do acervo. Reinicie o Apache e verifique o log se houver erro. A API permite HTTP apenas no próprio servidor. O HTTPS protege o login e permite solicitar a câmera no celular, com autorização do usuário. Veja [acesso à câmera no navegador](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) e [Alias do Apache](https://httpd.apache.org/docs/2.4/mod/mod_alias.html).
4. No Firewall do Windows, limite a entrada ao IP do servidor, porta TCP 443, perfil privado e sub-rede autorizada. Confira as permissões anteriores do Apache. Mantenha a porta 80, o MariaDB, o painel do XAMPP e o phpMyAdmin inacessíveis aos clientes. Não redirecione portas no roteador.
5. Nos clientes, salve o endereço `https://192.168.1.100/acervo/` nos favoritos, com o IP real. Não use o atalho local do servidor em outros computadores. Valide a conexão sem alertas de certificado, a câmera, o envio de arquivo e o acesso com a internet desligada. O servidor e a LAN precisam continuar ativos. Nenhum cliente instala o aplicativo ou o banco.

## 3. Trabalhar em equipe

Use **Acesso e usuários** no ícone de pessoa e crie uma conta individual por integrante. A função é um texto de identificação. O perfil controla as permissões na interface e na API.

| Ação | Administrador | Operador | Consulta |
| --- | --- | --- | --- |
| Ver, pesquisar e abrir fotos | Sim | Sim | Sim |
| Cadastrar e editar roupas e itens, emprestar e devolver | Sim | Sim | Não |
| Excluir, gerenciar classes e contas, consultar o histórico | Sim | Não | Não |

Os três perfis têm acesso aos detalhes dos registros, inclusive aos dados do responsável pelo empréstimo. Conceda acesso apenas a pessoas autorizadas. Alterar uma conta invalida as sessões anteriores dessa conta. Clique em **Sair** ao terminar em equipamento compartilhado.

- As abas visíveis consultam a revisão do banco a cada cinco segundos e ao voltar à aba. Só recarregam listas quando há mudanças. Durante um cadastro ou edição, a atualização das listas aguarda a saída do formulário. As pesquisas mantêm os filtros.
- Se outra pessoa gravar primeiro, o servidor recusa a edição ou exclusão desatualizada. O formulário mantém os campos para conferência. Copie o que quiser aproveitar, volte ao acervo e reabra o registro atualizado antes de salvar.
- **Acesso e usuários → Histórico** mostra data e hora locais do navegador, autor, operação e registro. Filtre pelo ID ou carregue os eventos anteriores. Os IDs de contas, classes e objetos podem coincidir. Confira o tipo. A mudança para Emprestado registra o empréstimo. A passagem de Emprestado para Disponível registra a devolução. Os dados anteriores do responsável não são copiados para o histórico.
- Cada roupa vale uma unidade. A situação de um item de classe personalizada vale para todas as suas unidades. Separe cadastros para situações diferentes. Classes aceitam até 30 campos, definidos na criação, e só podem ser excluídas vazias. O tema e a preferência de pular o início ficam no navegador.

## 4. Ativar o backup diário no HD externo

1. Em **Gerenciamento de Disco**, identifique o HD externo e reserve uma letra estável para ele. O exemplo usa **E:**. Crie `C:\Circolo\Backups-V4` no servidor e `E:\Circolo\Backups-V4` no HD físico externo. Proteja as duas pastas, pois os arquivos SQL incluem fotos, dados pessoais e hashes de senhas. O programa verifica letras diferentes no Windows. Confira se são discos físicos distintos.
2. No **Agendador de Tarefas** do Windows, escolha **Importar Tarefa** e abra `Backup diario.xml`. Dê o nome **Circolo V4 – Backup diário**. Selecione uma conta de serviço com acesso ao PHP, ao exportador e às duas pastas. Marque **Executar estando o usuário conectado ou não**. Confira os três caminhos em **Ações → Editar** e ajuste a letra do HD. O horário sugerido é 02h, pelo relógio do servidor.
3. Salve e use **Executar** para validar. Confira o resultado 0 e um arquivo .sql com seu .sha256 em cada destino. Os nomes contêm horário UTC. O [agendamento diário](https://learn.microsoft.com/en-us/windows/win32/taskschd/daily-trigger-example--xml-) tenta recuperar uma execução perdida e repetir uma falha até duas vezes com intervalos de 30 minutos.
4. A [exportação do MariaDB](https://mariadb.com/docs/server/clients-and-utilities/backup-restore-and-import-clients/mariadb-dump) usa uma transação e inclui as fotos. Evite alterar a estrutura do banco durante o backup. Se faltar o HD, a cópia local concluída fica preservada e a tarefa retorna erro. Reconecte o HD e execute a tarefa para gerar um novo par. A rotina não apaga cópias antigas. Acompanhe o espaço e o resultado da tarefa periodicamente.
5. Teste restaurações em banco de homologação vazio. Selecione esse banco no phpMyAdmin local e use **Importar**, conferindo o limite de upload e, para fotos grandes, max_allowed_packet de pelo menos 64M no MariaDB de destino. Confira registros, fotos, usuários e histórico antes de qualquer recuperação no servidor principal.

## 5. Testes de desenvolvimento

A suíte usa Node.js recente e os binários PHP e MariaDB do XAMPP. O comando de desenvolvimento é `node --test tests/*.test.cjs`. A execução inicia servidores locais temporários e um banco descartável com dados fictícios. O teste de restauração usa duas pastas temporárias e verifica o conteúdo da foto. A operação diária da aplicação dispensa Node.js e terminal.
