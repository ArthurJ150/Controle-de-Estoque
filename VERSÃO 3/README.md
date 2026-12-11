# Acervo do Circolo Trentino · Versão 3

A interface de roupas usa uma API PHP e o MySQL/MariaDB local do XAMPP. O banco `controle_de_estoque_v3` guarda os registros, as fotos e as contas. Ele começa vazio. A versão 3 não importa nem sincroniza a planilha, o Drive ou o banco `controle_de_estoque`.

## Abrir no Windows

1. Abra o painel do XAMPP e clique em **Start** na linha **MySQL**.
2. Abra **Iniciar.cmd** nesta pasta. Na primeira execução, o PHP cria o banco e as tabelas automaticamente.
3. Use [o acervo local](http://127.0.0.1:8073/) no navegador. Deixe a janela do servidor aberta. Para encerrar, pressione Ctrl+C nela.

O inicializador usa o PHP do XAMPP e dispensa o Apache. Abrir o HTML por duplo clique ou no Live Preview não inicia a API. A câmera depende de autorização do navegador. O seletor de arquivos funciona sem a câmera.

## Usar o acervo

- **Roupas** mantém as três etapas, o controle de posse, os dados do responsável, a foto, a pesquisa e os indicadores. Cada peça equivale a uma unidade. Ao selecionar Disponível, os dados do empréstimo são limpos.
- **Classes** exibe as quantidades gerais e por acervo. Crie classes com até 30 campos de texto, texto longo, número, data, seleção ou imagem. É possível renomear classes personalizadas e excluir as que estiverem vazias. Os campos ficam definidos na criação.
- **Novo item** permite definir a quantidade e a situação do registro. A situação vale para todas as unidades daquele registro. Para controlar situações diferentes, cadastre as unidades em registros separados.
- **Acesso e usuários** fica em Uso interno ou no ícone de pessoa. Por padrão, qualquer pessoa que use o computador pode abrir o acervo. Para exigir login, escolha **Ativar login** e crie o primeiro administrador. Guarde a senha. Administradores gerenciam usuários e funções. Os demais usuários também podem alterar o acervo. Não há conta predefinida nem recuperação de senha por e-mail.
- A preferência **Pular início** e o tema ficam no navegador. Os registros permanecem no MySQL ao fechar o servidor ou trocar de navegador.

## Configuração

Requer PHP 8.2 ou superior com `mysqli` e `mbstring`. A API aceita apenas conexões pelo endereço local do próprio computador. A pasta pública é `public`. Para usar o servidor sem abrir o navegador automaticamente, execute `Iniciar.cmd --sem-abrir`.

| Variável de ambiente | Valor padrão | Uso |
| --- | --- | --- |
| `ACERVO_PHP` | `C:\xampp\php\php.exe` | Caminho do PHP usado pelo inicializador |
| `ACERVO_PORTA` | `3306` | Porta do MySQL em 127.0.0.1 |
| `ACERVO_USUARIO` | `root` | Conta local do MySQL |
| `ACERVO_SENHA` | vazia | Senha da conta do MySQL |

Se o MySQL já tiver senha ou outra porta, configure as variáveis no ambiente antes de abrir o inicializador. A conta precisa poder criar o novo banco e as tabelas na primeira execução. Para uso contínuo, é possível usar uma conta limitada a leitura e escrita nesse banco. Os dados de conexão ficam separados das contas de usuário do acervo.

O esquema em `backend/controle_de_estoque.sql` é carregado por `backend/conexao.php` após selecionar o banco exclusivo. Não execute esse SQL no banco de outra versão.

## Armazenamento e cópia de segurança

- `categoria` identifica cada classe e guarda a definição dos campos. A categoria 1 é reservada a Roupas.
- `objeto` guarda a identificação, quantidade, situação, classe e os valores personalizados. O ID é único entre os acervos.
- `roupa` completa cada peça com os campos de identificação e empréstimo.
- `foto` guarda o JPEG em partes de até 512 KiB. A gravação da foto e do cadastro ocorre na mesma transação. Remover ou substituir a foto apaga a anterior. Excluir um registro também apaga as fotos dele.
- `usuarios` guarda nome, função, permissão de administrador e hash da senha.

**Para fazer backup, exporte o banco inteiro**, incluindo a tabela de fotos. Copiar apenas a pasta do projeto não preserva os cadastros. No phpMyAdmin, selecione somente `controle_de_estoque_v3` e use **Exportar** no formato SQL. Se usar o phpMyAdmin do XAMPP, inicie também o Apache. Guarde o arquivo em local protegido, pois ele contém fotos e dados pessoais.

## Testes

Com Node.js recente e XAMPP instalados, abra o terminal nesta pasta e execute

```powershell
node --test tests/carrossel.test.cjs tests/lista-carrossel.test.cjs tests/tela-celular.test.cjs tests/integracao.test.cjs
```

Os testes da interface simulam o navegador. Os de integração iniciam um servidor PHP e uma instância descartável do MariaDB em portas locais livres. Usam a pasta temporária do Windows e dados fictícios. Se o XAMPP estiver em outro local, ajuste `ACERVO_PHP` e `ACERVO_MYSQL_BIN` (pasta com os executáveis do MariaDB).
