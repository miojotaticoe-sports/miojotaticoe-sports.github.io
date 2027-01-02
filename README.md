# 🍜 Miojo Tático E-Sports

Site oficial da equipe amadora de CS2 **Miojo Tático**. As estatísticas vêm da API do **Leetify** e são sincronizadas automaticamente a cada 4 horas por um workflow do **GitHub Actions**, que atualiza os arquivos JSON em `mocks/`. O site é 100% estático e lê esses mocks diretamente no navegador, sem backend.

🌐 **Acesse o site:** [https://miojotaticoe-sports.github.io](https://miojotaticoe-sports.github.io)

---

## 🚀 Funcionalidades

- **Cards da Equipe:** exibição do rating Leetify, winrate % e total de partidas de cada jogador.
- **Modal Interativo de Jogador:** barras dinâmicas de Mira, Posicionamento e Utilitárias, Tempo de Reação, Flash em Amigos, % Headshot, Duetos de Abertura, Melhor Mapa e as 3 últimas partidas do jogador.
- **Histórico da Equipe Agrupado:** cruza as partidas recentes de todos os jogadores e mostra as 3 mais recentes com os avatares de quem estava em campo. Qualquer partida com pelo menos `MIN_TEAM_PLAYERS` Miojo(s) conta (hoje `1`, ou seja, vale até partida solo).
- **Última Vitória & Próxima Partida:** a "Última Vitória" é atualizada dinamicamente pela vitória mais recente do time (seguindo o mesmo critério de `MIN_TEAM_PLAYERS`) ou usa o registro estático de `data.js`; a "Próxima Partida" é estática, cadastrada em `data.js`.
- **Hall da Fama:** troféus calculados automaticamente a partir dos mocks (MVP Leetify, Rei da Mira, Reflexo de Gato, Terror dos Amigos, Mestre Utilitário).
- **Comparador X1 (Modo Versus):** compara dois jogadores lado a lado em rating, mira, posicionamento, utilitárias, winrate e tempo de reação.
- **Radar de Mapas:** taxa de vitória do time por mapa, considerando as mesmas partidas do histórico.
- **Notícias & Loja:** cards de notícias abrem um modal com o conteúdo completo; os itens da loja são fictícios (o botão de compra só exibe um alerta).
- **Automação Leetify (CI/CD):** cron a cada 4 horas via GitHub Actions atualiza os mocks sem custo de servidor. O script valida o payload antes de gravar, usa timeout, retry/backoff para 429/5xx e escrita atômica.

---

## 🛠️ Estrutura do Repositório

```text
miojotaticoe-sports.github.io/
├── .github/
│   └── workflows/
│       └── update-leetify.yml   # Workflow do GitHub Actions (cron a cada 4h + execução manual)
├── avatars/                      # Imagens de perfil dos jogadores
├── mocks/                        # Respostas JSON da API do Leetify por jogador
├── scripts/
│   └── fetch-leetify.js         # Script Node.js de busca e sincronização com o Leetify
├── data.js                       # Cadastro da equipe, IDs Steam64, notícias, loja e dados estáticos
├── index.html                    # Estrutura principal da página (HTML puro)
├── script.js                     # Lógica do frontend: renderização, filtros, modais e comparações
├── styles.css                    # Estilos (tema escuro, glassmorphism, grid/flexbox, responsivo)
├── logo.png                      # Logo oficial do time
├── leetify-badge.png             # Selo "Data provided by Leetify" exibido no rodapé
├── enemy.jpg                     # Imagem não referenciada pelo site (candidata a remoção)
├── LICENSE                       # Licença MIT
└── README.md
```

---

## 🧑‍💻 Rodando localmente

O site não tem build nem dependências no frontend. Como o `script.js` busca os arquivos de `mocks/` via `fetch`, sirva a pasta por HTTP (abrir `index.html` direto com `file://` pode ter os mocks bloqueados pelo navegador):

```bash
python -m http.server 8000
# depois abra http://localhost:8000
```

Para rodar a sincronização manualmente (requer Node.js 18+ e a chave da API):

```powershell
# PowerShell
$env:LEETIFY_API_KEY="sua-chave-aqui"
node scripts/fetch-leetify.js
```

```bash
# Bash
LEETIFY_API_KEY="sua-chave-aqui" node scripts/fetch-leetify.js
```

---

## 🔑 Configuração do GitHub Actions

Para a sincronização automática funcionar no repositório:

1. Vá em **Settings** no GitHub ➔ **Secrets and variables** ➔ **Actions**.
2. Crie a Secret de Repositório chamada `LEETIFY_API_KEY` com sua chave obtida no [Leetify Developer](https://leetify.com/app/developer).
3. Vá em **Actions** ➔ **General** e garanta que **Workflow permissions** esteja definido para *Read and write permissions*.
4. O workflow commita na branch `main` — se a branch padrão do repositório tiver outro nome, ajuste `branch` em `.github/workflows/update-leetify.yml`.

> O workflow valida a sintaxe dos arquivos JS (`node --check`) antes de sincronizar. O script de sync encerra com código de erro se nenhum jogador for atualizado; em falha parcial, avisa no log e mantém o mock anterior dos jogadores que falharam.

---

## ➕ Adicionando ou editando jogadores

Edite a lista `jogadores` em `data.js`:

```js
{
  nome: "Nome do Jogador",
  funcao: "Entry Fragger",
  foto: "avatars/arquivo.png",
  status: "Frase de efeito",
  mockFile: "mocks/arquivo.json",
  leetifyId: "uuid-opcional",
  steam64_id: "7656119..."
}
```

O script de sincronização usa `steam64_id` (preferencialmente) ou `leetifyId` para consultar a API e gravar o resultado em `mockFile`; quem não tem `mockFile` ou não tem nenhum ID cadastrado é ignorado pelo sync. No site, jogadores sem `mockFile` (ou cujo mock ainda não exista) aparecem com "Sem dados Leetify".
